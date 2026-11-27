import type { CollectorData, CreateOrderRequest } from '@/api/contracts'
import { readJson, uid, writeJson } from '@/lib/utils'

/**
 * Tentativa de compra persistida: guarda a chave de idempotência e o payload
 * exatamente como enviado. Reenvios (clique repetido, timeout, refresh) usam a
 * mesma chave e recuperam o mesmo pedido em vez de criar outro.
 */
export interface CheckoutAttempt {
  key: string
  fingerprint: string
  body: CreateOrderRequest
  orderId: string | null
  createdAt: string
}

const attemptKey = (userId: string) => `kurio:checkout-attempt:${userId}`
const draftKey = (userId: string) => `kurio:checkout-draft:${userId}`

export function fingerprintOf(body: CreateOrderRequest) {
  return JSON.stringify([body.quoteId, body.walletId, body.provider, body.network])
}

export function loadAttempt(userId: string) {
  return readJson<CheckoutAttempt | null>(attemptKey(userId), null)
}

export function saveAttempt(userId: string, attempt: CheckoutAttempt | null) {
  writeJson(attemptKey(userId), attempt)
}

/** Reaproveita a tentativa se o conteúdo é o mesmo; caso contrário, gera nova chave. */
export function attemptFor(userId: string, body: CreateOrderRequest): CheckoutAttempt {
  const current = loadAttempt(userId)
  const fingerprint = fingerprintOf(body)
  if (current && current.fingerprint === fingerprint && !current.orderId) return current
  const next: CheckoutAttempt = { key: uid('idem'), fingerprint, body, orderId: null, createdAt: new Date().toISOString() }
  saveAttempt(userId, next)
  return next
}

export type CheckoutDraft = Partial<CollectorData> & { walletId?: string; provider?: CreateOrderRequest['provider']; useOther?: boolean }

export function loadDraft(userId: string) {
  return readJson<CheckoutDraft | null>(draftKey(userId), null)
}

export function saveDraft(userId: string, draft: CheckoutDraft | null) {
  writeJson(draftKey(userId), draft)
}
