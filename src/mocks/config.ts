import { readJson, writeJson } from '@/lib/utils'

/**
 * Configuração dos cenários simulados. É persistida em localStorage para
 * sobreviver a refresh e pode ser alterada por URL (?scenario=nome), pelo
 * painel de cenários ou por window.__kurioMock (usado nos testes E2E).
 */
export interface MockConfig {
  /** Latência base das respostas REST. */
  latency: 'none' | 'fast' | 'normal' | 'slow' | 'variable'
  /** Comportamento da listagem do catálogo. */
  catalog: 'ok' | 'empty' | 'out-of-order'
  /** Quantidade de falhas 503 consecutivas antes de a listagem responder. */
  catalogFailures: number
  /** Sem conexão: todas as chamadas REST falham na camada de rede. */
  offline: boolean
  /** Próxima chamada autenticada responde 401 SESSION_EXPIRED. */
  expireSessionOnNextRequest: boolean
  /** Mutations de favoritos respondem 500. */
  favoritesFail: boolean
  /** Alteração disparada logo após a primeira cotação do checkout. */
  checkout: 'ok' | 'price-change' | 'sold-out'
  /** Resultado do pagamento simulado. */
  payment: 'confirm' | 'decline'
  /** A primeira criação de pedido demora além do timeout do cliente. */
  orderTimeoutOnce: boolean
  /** Tempo até o pedido sair de "pendente" (ms). */
  orderSettleMs: number
  /** A conexão da carteira é recusada pelo usuário (simulado). */
  walletReject: boolean
}

export const DEFAULT_CONFIG: MockConfig = {
  latency: 'normal',
  catalog: 'ok',
  catalogFailures: 0,
  offline: false,
  expireSessionOnNextRequest: false,
  favoritesFail: false,
  checkout: 'ok',
  payment: 'confirm',
  orderTimeoutOnce: false,
  orderSettleMs: 2500,
  walletReject: false,
}

/** Cenários nomeados e determinísticos (ver README > Cenários). */
export const SCENARIOS: Record<string, { label: string; config: Partial<MockConfig> }> = {
  default: { label: 'Padrão (sucesso)', config: {} },
  fast: { label: 'Sem latência (testes)', config: { latency: 'fast' } },
  slow: { label: 'Rede lenta (skeletons)', config: { latency: 'slow' } },
  variable: { label: 'Latência variável', config: { latency: 'variable' } },
  'out-of-order': { label: 'Respostas fora de ordem', config: { catalog: 'out-of-order' } },
  empty: { label: 'Catálogo vazio', config: { catalog: 'empty' } },
  'catalog-error': { label: 'Falha 503 no catálogo (recupera)', config: { catalogFailures: 3 } },
  offline: { label: 'Sem conexão', config: { offline: true } },
  'session-expired': { label: 'Sessão expira na próxima chamada', config: { expireSessionOnNextRequest: true } },
  'favorites-fail': { label: 'Falha ao favoritar', config: { favoritesFail: true } },
  'price-change': { label: 'Preço muda durante o checkout', config: { checkout: 'price-change' } },
  'sold-out': { label: 'Edição esgota durante o checkout', config: { checkout: 'sold-out' } },
  'payment-declined': { label: 'Pagamento recusado', config: { payment: 'decline' } },
  'order-timeout': { label: 'Timeout após criar pedido', config: { orderTimeoutOnce: true } },
  'pending-long': { label: 'Pedido pendente por 20s', config: { orderSettleMs: 20000 } },
  'wallet-reject': { label: 'Carteira recusa conexão', config: { walletReject: true } },
}

const CONFIG_KEY = 'kurio:mock:config'
const SCENARIO_KEY = 'kurio:mock:scenario'

let current: MockConfig = { ...DEFAULT_CONFIG, ...readJson<Partial<MockConfig>>(CONFIG_KEY, {}) }

export function getConfig(): MockConfig {
  return current
}

export function setConfig(patch: Partial<MockConfig>) {
  current = { ...current, ...patch }
  writeJson(CONFIG_KEY, current)
}

export function applyScenario(name: string): boolean {
  const scenario = SCENARIOS[name]
  if (!scenario) return false
  current = { ...DEFAULT_CONFIG, ...scenario.config }
  writeJson(CONFIG_KEY, current)
  writeJson(SCENARIO_KEY, name)
  return true
}

export function getScenarioName(): string {
  return readJson<string>(SCENARIO_KEY, 'default')
}

export function resetConfig() {
  current = { ...DEFAULT_CONFIG }
  writeJson(CONFIG_KEY, null)
  writeJson(SCENARIO_KEY, null)
}

// PRNG determinístico (mulberry32) para latências reprodutíveis.
let seed = 0x4b55_5249
export function resetRandom(value = 0x4b55_5249) {
  seed = value
}
export function random(): number {
  seed |= 0
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

export function latencyMs(): number {
  switch (current.latency) {
    case 'none':
      return 0
    case 'fast':
      return 20
    case 'slow':
      return 2200
    case 'variable':
      return Math.round(100 + random() * 1700)
    default:
      return Math.round(80 + random() * 160)
  }
}
