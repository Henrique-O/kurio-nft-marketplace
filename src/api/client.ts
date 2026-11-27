import axios, { AxiosError, type AxiosRequestConfig } from 'axios'
import { mocksReady } from '@/lib/mocks-ready'
import { getGuestId, sessionStore } from '@/lib/session'
import { API_BASE_URL, type ApiErrorBody, type ApiErrorCode } from './contracts'

/** Erro normalizado da API (transporte, HTTP ou contrato). */
export class ApiError extends Error {
  readonly status: number
  readonly code: ApiErrorCode | 'NETWORK_ERROR' | 'TIMEOUT' | 'CANCELED'
  readonly fields: Record<string, string>
  readonly details: unknown

  constructor(opts: { status: number; code: ApiError['code']; message: string; fields?: Record<string, string>; details?: unknown }) {
    super(opts.message)
    this.name = 'ApiError'
    this.status = opts.status
    this.code = opts.code
    this.fields = opts.fields ?? {}
    this.details = opts.details
  }

  /** Falhas transitórias que podem ser repetidas com segurança. */
  get isTransient() {
    return this.code === 'NETWORK_ERROR' || this.code === 'TIMEOUT' || this.status >= 500
  }

  get isAuth() {
    return this.code === 'SESSION_EXPIRED' || this.code === 'UNAUTHORIZED'
  }
}

export function isApiError(e: unknown): e is ApiError {
  return e instanceof ApiError
}

export const http = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15_000,
  headers: { 'Content-Type': 'application/json' },
})

http.interceptors.request.use(async (config) => {
  await mocksReady
  const session = sessionStore.get()
  if (session) config.headers.set('Authorization', `Bearer ${session.token}`)
  config.headers.set('X-Guest-Id', getGuestId())
  return config
})

http.interceptors.response.use(
  (response) => {
    // Proteção de contrato: a API sempre responde JSON (ou vazio).
    const type = String(response.headers['content-type'] ?? '')
    if (response.status !== 204 && response.data !== '' && !type.includes('application/json')) {
      return Promise.reject(new ApiError({ status: 502, code: 'INTERNAL_ERROR', message: 'Resposta inesperada do servidor.' }))
    }
    return response
  },
  (error: AxiosError<ApiErrorBody>) => {
    if (axios.isCancel(error)) {
      return Promise.reject(new ApiError({ status: 0, code: 'CANCELED', message: 'Requisição cancelada.' }))
    }
    if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
      return Promise.reject(new ApiError({ status: 0, code: 'TIMEOUT', message: 'A requisição demorou demais para responder.' }))
    }
    if (!error.response) {
      return Promise.reject(new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'Sem conexão com o servidor. Verifique sua rede.' }))
    }
    const { status, data } = error.response
    const body = data?.error
    const apiError = new ApiError({
      status,
      code: body?.code ?? (status >= 500 ? 'INTERNAL_ERROR' : 'VALIDATION_ERROR'),
      message: body?.message ?? 'Algo deu errado. Tente novamente.',
      fields: body?.fields,
      details: body?.details,
    })
    // Sessão inválida em uma chamada autenticada: encerra e deixa a UI retomar o fluxo.
    const sentAuth = Boolean(error.config?.headers?.Authorization)
    if (sentAuth && apiError.isAuth && sessionStore.get()) sessionStore.end('expired')
    return Promise.reject(apiError)
  },
)

export async function request<T>(config: AxiosRequestConfig): Promise<T> {
  const res = await http.request<T>(config)
  return res.data
}
