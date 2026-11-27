import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function uid(prefix = ''): string {
  const rnd = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2)
  return prefix ? `${prefix}_${rnd}` : rnd
}

export function shortAddress(address: string, size = 4): string {
  if (address.length <= size * 2 + 3) return address
  return `${address.slice(0, size + 2)}…${address.slice(-size)}`
}

export function safeStorage() {
  try {
    const k = '__kurio_probe__'
    window.localStorage.setItem(k, '1')
    window.localStorage.removeItem(k)
    return window.localStorage
  } catch {
    return null
  }
}

export function readJson<T>(key: string, fallback: T, storage: Storage | null = safeStorage()): T {
  try {
    const raw = storage?.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

export function writeJson(key: string, value: unknown, storage: Storage | null = safeStorage()) {
  try {
    if (value === undefined || value === null) storage?.removeItem(key)
    else storage?.setItem(key, JSON.stringify(value))
  } catch {
    /* armazenamento indisponível: segue sem persistência */
  }
}
