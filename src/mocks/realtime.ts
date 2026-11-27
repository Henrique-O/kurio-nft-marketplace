import { ws } from 'msw'
import { toSocketIo } from '@mswjs/socket.io-binding'
import { REALTIME_URL, type NftUpdatedEvent, type OrderUpdatedEvent, type RealtimeEvent } from '@/api/contracts'
import { db, nextEventId, now, onDbChange } from './db'

/**
 * Servidor Socket.IO simulado com MSW (`ws.link`) + @mswjs/socket.io-binding.
 * O cliente real (`socket.io-client`, transporte websocket) conecta-se a
 * REALTIME_URL; os eventos são emitidos a partir de mudanças no banco
 * simulado, de modo que REST e tempo real permanecem consistentes.
 */

// O MSW remove o prefixo /socket.io/ ao comparar URLs de conexões Socket.IO.
const realtime = ws.link(`${REALTIME_URL}/*`)

type Io = ReturnType<typeof toSocketIo>
interface Conn {
  id: number
  io: Io
  userId: string | null
  /** O cliente concluiu o handshake (já enviou session:join/leave). */
  ready: boolean
  close: () => void
}

const connections = new Map<number, Conn>()
let connSeq = 0
let offline = false
/** Últimos eventos emitidos (para reemitir duplicatas/antigos nos cenários). */
const history: RealtimeEvent[] = []

function deliver(event: RealtimeEvent) {
  history.push(event)
  if (history.length > 50) history.shift()
  for (const conn of connections.values()) {
    if (event.userId && conn.userId !== event.userId) continue
    conn.io.client.emit(event.type, event)
  }
}

export const realtimeHandlers = [
  realtime.addEventListener('connection', (connection) => {
    if (offline) {
      // Conexão indisponível: encerra imediatamente para o cliente tentar de novo.
      queueMicrotask(() => connection.client.close(1011, 'offline'))
      return
    }
    const io = toSocketIo(connection)
    const id = ++connSeq
    // Engine.IO exige pings do servidor; sem eles o cliente desconecta por timeout.
    const ping = setInterval(() => {
      try {
        connection.client.send('2')
      } catch {
        /* conexão já encerrada */
      }
    }, 20_000)
    const conn: Conn = {
      id,
      io,
      userId: null,
      ready: false,
      close: () => connection.client.close(1000, 'server close'),
    }
    connections.set(id, conn)

    io.client.on('session:join', (_event, payload: { token?: string }) => {
      const session = payload?.token ? db().sessions[payload.token] : undefined
      conn.userId = session && session.expiresAt > now() ? session.userId : null
      conn.ready = true
      io.client.emit('session:joined', { authenticated: Boolean(conn.userId) })
    })
    io.client.on('session:leave', () => {
      conn.userId = null
      conn.ready = true
    })

    connection.client.addEventListener('close', () => {
      clearInterval(ping)
      connections.delete(id)
    })
  }),
]

onDbChange((change) => {
  if (change.type === 'nft') {
    const { nft } = change
    const event: NftUpdatedEvent = {
      eventId: nextEventId(),
      type: 'nft.updated',
      resource: { type: 'nft', id: nft.id },
      version: nft.version,
      occurredAt: new Date(now()).toISOString(),
      data: {
        nftId: nft.id,
        price: nft.price,
        available: nft.available,
        editions: nft.editions.map((e) => ({ id: e.id, price: e.price, available: e.available })),
      },
    }
    deliver(event)
  } else {
    const { order } = change
    const event: OrderUpdatedEvent = {
      eventId: nextEventId(),
      type: 'order.updated',
      resource: { type: 'order', id: order.id },
      version: order.version,
      occurredAt: new Date(now()).toISOString(),
      userId: order.userId,
      data: { orderId: order.id, status: order.status, txHash: order.txHash, rejectionReason: order.rejectionReason },
    }
    deliver(event)
  }
})

export const realtimeControl = {
  connections: () => [...connections.values()].map((c) => ({ id: c.id, userId: c.userId, ready: c.ready })),
  /** Reemite o último evento (mesmo eventId) para testar deduplicação. */
  replayLast(type?: RealtimeEvent['type']) {
    const event = [...history].reverse().find((e) => !type || e.type === type)
    if (event) deliver({ ...event })
    return event ?? null
  },
  /** Emite um evento com versão anterior (deve ser descartado pelo cliente). */
  emitStale(type: RealtimeEvent['type'] = 'nft.updated') {
    const event = [...history].reverse().find((e) => e.type === type)
    if (!event) return null
    const stale = { ...event, eventId: nextEventId(), version: Math.max(0, event.version - 1) } as RealtimeEvent
    if (stale.type === 'nft.updated') stale.data = { ...stale.data, price: '0.01', available: 999 }
    if (stale.type === 'order.updated') stale.data = { ...stale.data, status: 'pending' }
    deliver(stale)
    return stale
  },
  /** Emite um evento de pedido destinado a outro usuário (não pode ser aplicado). */
  emitForeignOrder(userId: string, orderId: string) {
    const event: OrderUpdatedEvent = {
      eventId: nextEventId(),
      type: 'order.updated',
      resource: { type: 'order', id: orderId },
      version: 999,
      occurredAt: new Date(now()).toISOString(),
      userId,
      data: { orderId, status: 'confirmed', txHash: '0xforeign', rejectionReason: null },
    }
    // Entrega forçada a todas as conexões, simulando vazamento de sessão anterior.
    history.push(event)
    for (const conn of connections.values()) conn.io.client.emit(event.type, event)
    return event
  },
  /** Derruba as conexões e recusa novas até `setOnline(true)`. */
  setOnline(online: boolean) {
    offline = !online
    if (offline) for (const conn of connections.values()) conn.close()
  },
  isOnline: () => !offline,
}
