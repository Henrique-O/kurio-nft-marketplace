import { useSyncExternalStore } from 'react'
import type { User } from '@/api/contracts'
import { readJson, uid, writeJson } from './utils'

export interface StoredSession {
  token: string
  user: User
  expiresAt: string
}

export type SessionEndReason = 'logout' | 'expired' | 'switch'

const SESSION_KEY = 'kurio:session'
const GUEST_KEY = 'kurio:guest-id'

let current: StoredSession | null = readJson<StoredSession | null>(SESSION_KEY, null)
const listeners = new Set<() => void>()
const endListeners = new Set<(reason: SessionEndReason, previous: StoredSession) => void>()

function emit() {
  for (const l of listeners) l()
}

/**
 * Store da sessão (token em localStorage, sem senha). Exposto como store
 * externo para React (useSyncExternalStore) e para o cliente Axios.
 */
export const sessionStore = {
  get: () => current,
  set(next: StoredSession) {
    const previous = current
    if (previous && previous.user.id !== next.user.id) {
      for (const l of endListeners) l('switch', previous)
    }
    current = next
    writeJson(SESSION_KEY, next)
    emit()
  },
  updateUser(patch: Partial<User>) {
    if (!current) return
    current = { ...current, user: { ...current.user, ...patch } }
    writeJson(SESSION_KEY, current)
    emit()
  },
  end(reason: SessionEndReason) {
    const previous = current
    if (!previous) return
    current = null
    writeJson(SESSION_KEY, null)
    for (const l of endListeners) l(reason, previous)
    emit()
  },
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  },
  onEnd(listener: (reason: SessionEndReason, previous: StoredSession) => void) {
    endListeners.add(listener)
    return () => {
      endListeners.delete(listener)
    }
  },
}

// Sincroniza logout/login entre abas.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== SESSION_KEY) return
    const next = readJson<StoredSession | null>(SESSION_KEY, null)
    if (!next && current) {
      const previous = current
      current = null
      for (const l of endListeners) l('logout', previous)
    } else if (next && next.user.id !== current?.user.id) {
      if (current) for (const l of endListeners) l('switch', current)
      current = next
    }
    emit()
  })
}

export function useSession() {
  return useSyncExternalStore(sessionStore.subscribe, sessionStore.get, sessionStore.get)
}

export function getGuestId(): string {
  let id = readJson<string | null>(GUEST_KEY, null)
  if (!id) {
    id = uid('guest')
    writeJson(GUEST_KEY, id)
  }
  return id
}
