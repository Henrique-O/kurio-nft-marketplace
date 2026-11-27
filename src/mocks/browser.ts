import { setupWorker } from 'msw/browser'
import { applyScenario, getConfig, getScenarioName, resetConfig, resetRandom, SCENARIOS, setConfig, type MockConfig } from './config'
import { db, findNft, initDb, now, persist, resetDb, settleDueOrders, updateEdition } from './db'
import { defaultEdition } from './fixtures'
import { accountHandlers } from './handlers/account'
import { commerceHandlers } from './handlers/commerce'
import { realtimeControl, realtimeHandlers } from './realtime'

export const worker = setupWorker(...accountHandlers, ...commerceHandlers, ...realtimeHandlers)

/** API de controle da simulação (painel de cenários e testes Playwright). */
export const mockControl = {
  scenarios: Object.fromEntries(Object.entries(SCENARIOS).map(([k, v]) => [k, v.label])),
  getScenario: getScenarioName,
  getConfig,
  setConfig: (patch: Partial<MockConfig>) => setConfig(patch),
  scenario(name: string) {
    if (!applyScenario(name)) throw new Error(`Cenário desconhecido: ${name}`)
  },
  async reset() {
    resetConfig()
    resetRandom()
    await resetDb()
  },
  /** Altera o preço de uma edição (padrão: edição padrão do NFT) e emite nft.updated. */
  setPrice(nftId: string, price: string, editionId?: string) {
    const nft = findNft(nftId)
    if (!nft) throw new Error(`NFT inexistente: ${nftId}`)
    const id = editionId ?? defaultEdition(nft.editions).id
    return updateEdition(nftId, id, { price })
  },
  setAvailability(nftId: string, available: number, editionId?: string) {
    const nft = findNft(nftId)
    if (!nft) throw new Error(`NFT inexistente: ${nftId}`)
    const id = editionId ?? defaultEdition(nft.editions).id
    return updateEdition(nftId, id, { available })
  },
  expireSessions() {
    for (const s of Object.values(db().sessions)) s.expiresAt = now() - 1
    persist()
  },
  settleOrders: settleDueOrders,
  /** Pedidos existentes (usado nos testes para garantir que não há duplicidade). */
  orders: () => Object.values(db().orders).map((o) => ({ id: o.id, status: o.status, userId: o.userId, total: o.total })),
  realtime: realtimeControl,
}

declare global {
  interface Window {
    __kurioMock?: typeof mockControl
  }
}

function scheduleSettlements() {
  settleDueOrders()
  for (const st of db().settlements) {
    setTimeout(settleDueOrders, Math.max(0, st.settleAt - now()) + 10)
  }
}

function disableServiceWorkerSupport() {
  const proto = Object.getPrototypeOf(navigator) as Record<string, unknown>
  if (Object.getOwnPropertyDescriptor(proto, 'serviceWorker')?.configurable) delete proto.serviceWorker
}

export async function startMocks({ reset, scenario }: { reset: string | null; scenario: string | null }) {
  await initDb()
  if (reset) await mockControl.reset()
  if (scenario) applyScenario(scenario)
  window.__kurioMock = mockControl
  const NO_SW_KEY = 'kurio:mock:no-service-worker'
  const forceFallback = window.sessionStorage.getItem(NO_SW_KEY) === '1'
  if (forceFallback) disableServiceWorkerSupport()
  try {
    await worker.start({
      onUnhandledRequest: 'bypass',
      quiet: true,
      serviceWorker: { url: '/mockServiceWorker.js' },
    })
  } catch (error) {
    // Ambientes que bloqueiam Service Workers (webviews, navegação privada
    // restrita): recarrega uma única vez no modo fallback do MSW, que
    // intercepta fetch/XHR diretamente na página.
    if (forceFallback) throw error
    console.warn('[mocks] Service Worker indisponível; recarregando no modo fallback do MSW.', error)
    window.sessionStorage.setItem(NO_SW_KEY, '1')
    window.location.reload()
    await new Promise(() => {})
  }
  scheduleSettlements()
}
