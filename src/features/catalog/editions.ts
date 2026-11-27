import type { Edition } from '@/api/contracts'
import { cmp } from '@/lib/money'

/** Edição padrão: a mais acessível disponível (exceto aberta), igual à regra da API. */
export function defaultEditionOf(editions: Edition[]): Edition | undefined {
  const sorted = [...editions].sort((a, b) => cmp(a.price, b.price))
  return sorted.find((e) => e.available > 0 && e.kind !== 'aberta') ?? sorted.find((e) => e.available > 0) ?? sorted[0]
}
