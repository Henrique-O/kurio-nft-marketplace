import { delay, HttpResponse } from 'msw'
import type { ApiErrorBody, ApiErrorCode } from '@/api/contracts'
import { getConfig, latencyMs, setConfig } from './config'
import { db, findUser, now, type DbUser } from './db'

export const API = '*/api'

export function errorResponse(status: number, code: ApiErrorCode, message: string, extra: Partial<ApiErrorBody['error']> = {}) {
  return HttpResponse.json<ApiErrorBody>({ error: { code, message, ...extra } }, { status })
}

/** Aplica latência e indisponibilidade de rede configuradas no cenário. */
export async function networkGate(extraDelay = 0): Promise<Response | null> {
  const ms = latencyMs() + extraDelay
  if (ms > 0) await delay(ms)
  if (getConfig().offline) return HttpResponse.error()
  return null
}

export function guestIdOf(request: Request) {
  return request.headers.get('x-guest-id')
}

export type AuthResult = { user: DbUser; token: string } | { response: Response }

/**
 * Resolve a sessão a partir do header Authorization. Respeita o cenário de
 * expiração forçada e o TTL da sessão (controlável pelo relógio do teste).
 */
export function authenticate(request: Request): AuthResult {
  const header = request.headers.get('authorization') ?? ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : ''
  if (!token) return { response: errorResponse(401, 'UNAUTHORIZED', 'Faça login para continuar.') }
  const session = db().sessions[token]
  if (!session) return { response: errorResponse(401, 'SESSION_EXPIRED', 'Sua sessão expirou. Entre novamente.') }
  if (getConfig().expireSessionOnNextRequest) {
    setConfig({ expireSessionOnNextRequest: false })
    delete db().sessions[token]
    return { response: errorResponse(401, 'SESSION_EXPIRED', 'Sua sessão expirou. Entre novamente.') }
  }
  if (session.expiresAt <= now()) {
    delete db().sessions[token]
    return { response: errorResponse(401, 'SESSION_EXPIRED', 'Sua sessão expirou. Entre novamente.') }
  }
  const user = findUser(session.userId)
  if (!user) return { response: errorResponse(401, 'UNAUTHORIZED', 'Usuário não encontrado.') }
  return { user, token }
}

/** Sessão opcional (rotas públicas que se comportam diferente quando autenticado). */
export function optionalAuth(request: Request): AuthResult | null {
  const header = request.headers.get('authorization')
  if (!header) return null
  return authenticate(request)
}

export async function readBody<T>(request: Request): Promise<Partial<T>> {
  try {
    return ((await request.json()) ?? {}) as Partial<T>
  } catch {
    return {}
  }
}

export function validationError(fields: Record<string, string>) {
  return errorResponse(422, 'VALIDATION_ERROR', 'Revise os campos destacados.', { fields })
}

export const isEmail = (v: unknown) => typeof v === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim())
export const isStrongPassword = (v: unknown) =>
  typeof v === 'string' && v.length >= 8 && /[A-Za-z]/.test(v) && /\d/.test(v)
export const isAddress = (v: unknown) => typeof v === 'string' && /^0x[a-fA-F0-9]{40}$/.test(v.trim())
export const isUsername = (v: unknown) => typeof v === 'string' && /^[a-z0-9._-]{3,30}$/i.test(v.trim())
export const required = (v: unknown) => typeof v === 'string' && v.trim().length > 0
