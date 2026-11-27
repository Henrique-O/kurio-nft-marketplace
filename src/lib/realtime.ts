import type { QueryClient } from '@tanstack/react-query'
import type { Socket } from 'socket.io-client'
import { toast } from 'sonner'
import {
  REALTIME_URL,
  type CatalogResponse,
  type FeaturedResponse,
  type NftDetail,
  type NftSummary,
  type NftUpdatedEvent,
  type Order,
  type OrderUpdatedEvent,
} from '@/api/contracts'
import { keys } from '@/api/queries'
import { mocksReady } from './mocks-ready'
import { cmp, formatEth } from './money'
import { sessionStore } from './session'

/**
 * Cliente de tempo real (socket.io-client). Responsabilidades:
 * - deduplicar eventos pelo `eventId` e descartar versões antigas;
 * - aplicar `nft.updated` no cache (catálogo, detalhe, destaque) e invalidar
 *   carrinho/cotação; aplicar `order.updated` somente para o usuário atual;
 * - reconciliar com REST após reconexão (invalidação dos recursos ativos);
 * - liberar listeners/subscriptions ao trocar de sessão.
 */

type Listener = () => void

export type ConnectionState = 'connecting' | 'connected' | 'disconnected'

class RealtimeClient {
  private socket: Socket | null = null
  private qc: QueryClient | null = null
  private seen = new Set<string>()
  private seenOrder: string[] = []
  private versions = new Map<string, number>()
  private state: ConnectionState = 'disconnected'
  private stateListeners = new Set<Listener>()
  private changes = new Set<(e: NftUpdatedEvent) => void>()

  private starting = false

  start(qc: QueryClient) {
    this.qc = qc
    this.stopped = false
    if (this.socket || this.starting) return
    this.starting = true
    this.setState('connecting')
    // Import tardio: mantém o socket.io-client fora do bundle inicial e garante
    // que ele capture o WebSocket já interceptado pela camada de mocks.
    void mocksReady.then(() => import('socket.io-client')).then(({ io }) => {
      this.starting = false
      if (this.stopped) {
        this.stopped = false
        return
      }
      this.connect(io)
    })
  }

  private stopped = false

  private connect(io: typeof import('socket.io-client').io) {
    const socket = io(REALTIME_URL, {
      transports: ['websocket'],
      reconnectionDelay: 800,
      reconnectionDelayMax: 4_000,
      timeout: 8_000,
    })
    this.socket = socket

    socket.on('connect', () => {
      this.setState('connected')
      this.joinSession()
      // Reconcilia em toda conexão, inclusive a primeira: eventos emitidos entre
      // a leitura REST inicial e a assinatura do socket seriam perdidos.
      this.reconcile()
    })
    socket.on('disconnect', () => this.setState('disconnected'))
    socket.on('connect_error', () => this.setState('disconnected'))
    socket.io.on('reconnect_attempt', () => this.setState('connecting'))

    socket.on('nft.updated', (event: NftUpdatedEvent) => this.onNftUpdated(event))
    socket.on('order.updated', (event: OrderUpdatedEvent) => this.onOrderUpdated(event))
  }

  stop() {
    if (this.starting) this.stopped = true
    if (!this.socket) return
    this.socket.removeAllListeners()
    this.socket.io.removeAllListeners()
    this.socket.disconnect()
    this.socket = null
    this.setState('disconnected')
  }

  /** Atualiza a identidade da conexão após login/logout/troca de usuário. */
  joinSession() {
    if (!this.socket?.connected) return
    const session = sessionStore.get()
    this.socket.emit(session ? 'session:join' : 'session:leave', { token: session?.token })
  }

  /** Esquece o estado de deduplicação ligado à sessão anterior. */
  resetSessionState() {
    for (const key of [...this.versions.keys()]) if (key.startsWith('order:')) this.versions.delete(key)
    this.joinSession()
  }

  getState = () => this.state

  subscribeState = (l: Listener) => {
    this.stateListeners.add(l)
    return () => {
      this.stateListeners.delete(l)
    }
  }

  /** Assinatura de mudanças de NFT (ex.: aviso no checkout). Retorna o unsubscribe. */
  onNftChange(listener: (e: NftUpdatedEvent) => void) {
    this.changes.add(listener)
    return () => {
      this.changes.delete(listener)
    }
  }

  private setState(next: ConnectionState) {
    if (this.state === next) return
    this.state = next
    for (const l of this.stateListeners) l()
  }

  /** Retorna false se o evento é duplicado ou mais antigo que o estado conhecido. */
  private accept(eventId: string, resourceKey: string, version: number, cachedVersion?: number) {
    if (this.seen.has(eventId)) return false
    this.seen.add(eventId)
    this.seenOrder.push(eventId)
    if (this.seenOrder.length > 500) this.seen.delete(this.seenOrder.shift()!)
    const known = Math.max(this.versions.get(resourceKey) ?? 0, cachedVersion ?? 0)
    if (version <= known) return false
    this.versions.set(resourceKey, version)
    return true
  }

  private onNftUpdated(event: NftUpdatedEvent) {
    const qc = this.qc
    if (!qc) return
    const { nftId } = event.data
    const detail = qc.getQueryData<NftDetail>(keys.nft(nftId))
    if (!this.accept(event.eventId, `nft:${nftId}`, event.version, detail?.version)) return

    const patchSummary = <T extends NftSummary>(n: T): T =>
      n.id === nftId && event.version > n.version ? { ...n, price: event.data.price, available: event.data.available, version: event.version } : n

    qc.setQueryData<NftDetail>(keys.nft(nftId), (old) =>
      old && event.version > old.version
        ? {
            ...patchSummary(old),
            editions: old.editions.map((e) => {
              const next = event.data.editions.find((x) => x.id === e.id)
              return next ? { ...e, price: next.price, available: next.available } : e
            }),
          }
        : old,
    )
    qc.setQueriesData<CatalogResponse>({ queryKey: keys.catalogAll }, (old) => (old ? { ...old, items: old.items.map(patchSummary) } : old))
    qc.setQueryData<FeaturedResponse>(keys.featured, (old) =>
      old ? { hero: old.hero.map(patchSummary), spotlight: patchSummary(old.spotlight) } : old,
    )
    // Uma leitura REST que já estava em andamento pode ter saído antes do evento
    // e, ao chegar, sobrescreveria o cache com o valor antigo. Cancela e refaz.
    for (const queryKey of [keys.nft(nftId), keys.catalogAll, keys.featured]) {
      if (qc.isFetching({ queryKey }) > 0) void qc.invalidateQueries({ queryKey })
    }

    // Carrinho e cotação dependem de preço/estoque: refaz a leitura na API.
    const carts = qc.getQueriesData<{ items: { nftId: string; name: string; unitPrice: string; editionId: string }[] }>({ queryKey: ['cart'] })
    const inCart = carts.flatMap(([, c]) => c?.items ?? []).filter((i) => i.nftId === nftId)
    if (inCart.length > 0) {
      const item = inCart[0]
      const edition = event.data.editions.find((e) => e.id === item.editionId)
      if (edition) {
        const priceChanged = cmp(edition.price, item.unitPrice) !== 0
        if (edition.available === 0) {
          toast.warning(`${item.name} esgotou`, { description: 'Revise seu carrinho antes de finalizar.' })
        } else if (priceChanged) {
          toast.info(`Preço de ${item.name} atualizado`, {
            description: `${formatEth(item.unitPrice)} → ${formatEth(edition.price)}. O resumo foi recalculado.`,
          })
        }
      }
      qc.invalidateQueries({ queryKey: ['cart'] })
    }
    for (const l of this.changes) l(event)
  }

  private onOrderUpdated(event: OrderUpdatedEvent) {
    const qc = this.qc
    const session = sessionStore.get()
    // Eventos privados de outra sessão/usuário nunca são aplicados.
    if (!qc || !session || event.userId !== session.user.id) return
    const key = keys.order(session.user.id, event.data.orderId)
    const cached = qc.getQueryData<Order>(key)
    if (!this.accept(event.eventId, `order:${event.data.orderId}`, event.version, cached?.version)) return
    if (cached && (cached.status === 'confirmed' || cached.status === 'rejected')) return // terminais
    if (cached) {
      qc.setQueryData<Order>(key, {
        ...cached,
        status: event.data.status,
        txHash: event.data.txHash,
        explorerUrl: event.data.txHash ? `https://etherscan.io/tx/${event.data.txHash}` : null,
        rejectionReason: event.data.rejectionReason,
        version: event.version,
      })
    }
    // Busca o snapshot completo (recibo) na API.
    qc.invalidateQueries({ queryKey: key })
    if (event.data.status === 'confirmed') {
      qc.invalidateQueries({ queryKey: ['cart'] })
      qc.invalidateQueries({ queryKey: ['nfts'] })
    }
  }

  /** Após reconectar, eventos podem ter sido perdidos: revalida recursos ativos. */
  private reconcile() {
    const qc = this.qc
    if (!qc) return
    qc.invalidateQueries({ queryKey: ['nfts'], refetchType: 'active' })
    qc.invalidateQueries({ queryKey: ['cart'], refetchType: 'active' })
    const session = sessionStore.get()
    if (session) qc.invalidateQueries({ queryKey: ['user', session.user.id, 'order'], refetchType: 'active' })
  }
}

export const realtime = new RealtimeClient()
