import type {
  Cart,
  CartItem,
  NftDetail,
  NftSummary,
  Order,
  Quote,
  QuoteIssue,
  QuoteLine,
  User,
  Wallet,
} from '@/api/contracts'
import { add, cmp, mul, percentOf, sub } from '@/lib/money'
import { readJson, uid, writeJson } from '@/lib/utils'
import { buildNfts, COUPONS, defaultEdition, FIXTURE_USERS, NETWORK_FEE, REFERENCE_DATE } from './fixtures'

/**
 * "Banco" em memória da API simulada, persistido em localStorage para
 * sustentar refresh. Mantém estado consistente entre catálogo, favoritos,
 * carrinho, perfil, carteiras e pedidos. `resetDb()` restaura o cenário
 * conhecido a partir das fixtures.
 */

export interface DbUser extends Omit<User, 'avatarUrl'> {
  passwordHash: string
  salt: string
  avatarUrl: string | null
  ensName: string
  walletNickname: string
}

interface StoredCartLine {
  nftId: string
  editionId: string
  quantity: number
  /** Preço visto pelo cliente na última leitura do carrinho. */
  seenPrice: string
}

interface StoredCart {
  lines: StoredCartLine[]
  coupon: string | null
  version: number
}

interface IdempotencyRecord {
  key: string
  userId: string
  fingerprint: string
  orderId: string
}

interface PendingSettlement {
  orderId: string
  settleAt: number
  outcome: 'confirm' | 'decline'
}

export interface DbState {
  nfts: NftDetail[]
  users: DbUser[]
  sessions: Record<string, { userId: string; expiresAt: number }>
  favorites: Record<string, string[]>
  carts: Record<string, StoredCart>
  quotes: Record<string, Quote & { owner: string }>
  orders: Record<string, Order & { idempotencyKey: string }>
  idempotency: Record<string, IdempotencyRecord>
  settlements: PendingSettlement[]
  wallets: Record<string, { primary: Wallet | null; secondary: Wallet | null }>
  eventSeq: number
}

const STORAGE_KEY = 'kurio:mock:db:v1'
export const SESSION_TTL_MS = 30 * 60 * 1000

let state: DbState | null = null

type Listener = (change: DbChange) => void
export type DbChange = { type: 'nft'; nft: NftDetail } | { type: 'order'; order: Order }
const listeners = new Set<Listener>()

export function onDbChange(listener: Listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function notify(change: DbChange) {
  for (const l of listeners) l(change)
}

export async function hashPassword(password: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${password}`)
  const digest = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

async function seed(): Promise<DbState> {
  const users: DbUser[] = []
  const wallets: DbState['wallets'] = {}
  for (const u of FIXTURE_USERS) {
    const salt = `salt-${u.id}`
    users.push({
      id: u.id,
      username: u.username,
      email: u.email,
      displayName: u.displayName,
      avatarUrl: null,
      ensName: u.ensName,
      walletNickname: u.walletNickname,
      salt,
      passwordHash: await hashPassword(u.password, salt),
    })
    wallets[u.id] = {
      primary: u.wallets.primary ? { ...u.wallets.primary, id: `wal_${u.id}_primary`, slot: 'primary' } : null,
      secondary: u.wallets.secondary ? { ...u.wallets.secondary, id: `wal_${u.id}_secondary`, slot: 'secondary' } : null,
    }
  }
  return {
    nfts: buildNfts(),
    users,
    sessions: {},
    favorites: { usr_ana: ['nft-552'], usr_bruno: [] },
    carts: {},
    quotes: {},
    orders: {},
    idempotency: {},
    settlements: [],
    wallets,
    eventSeq: 0,
  }
}

export async function initDb(): Promise<DbState> {
  const stored = readJson<DbState | null>(STORAGE_KEY, null)
  state = stored ?? (await seed())
  persist()
  return state
}

export async function resetDb() {
  state = await seed()
  persist()
}

export function db(): DbState {
  if (!state) throw new Error('Mock DB não inicializado')
  return state
}

export function persist() {
  writeJson(STORAGE_KEY, state)
}

export function nextEventId(): string {
  const s = db()
  s.eventSeq += 1
  persist()
  return `evt_${String(s.eventSeq).padStart(6, '0')}`
}

/** Relógio da simulação (respeita o relógio controlado pelo Playwright). */
export const now = () => Date.now()

// ---------------------------------------------------------------------------
// Usuários e sessão
// ---------------------------------------------------------------------------

export function toPublicUser(u: DbUser): User {
  return { id: u.id, username: u.username, email: u.email, displayName: u.displayName, avatarUrl: u.avatarUrl }
}

export function createSession(userId: string) {
  const token = uid('tok')
  const expiresAt = now() + SESSION_TTL_MS
  db().sessions[token] = { userId, expiresAt }
  persist()
  return { token, expiresAt: new Date(expiresAt).toISOString() }
}

export function findUserByEmail(email: string) {
  return db().users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase())
}

export function findUser(id: string) {
  return db().users.find((u) => u.id === id)
}

// ---------------------------------------------------------------------------
// NFTs
// ---------------------------------------------------------------------------

export function findNft(id: string) {
  return db().nfts.find((n) => n.id === id)
}

export function toSummary(n: NftDetail): NftSummary {
  return {
    id: n.id,
    tokenId: n.tokenId,
    name: n.name,
    image: n.image,
    collection: n.collection,
    network: n.network,
    price: n.price,
    originalPrice: n.originalPrice,
    rarity: n.rarity,
    available: n.available,
    listedAt: n.listedAt,
    popularity: n.popularity,
    version: n.version,
  }
}

export function isNew(n: NftSummary) {
  return REFERENCE_DATE.getTime() - new Date(n.listedAt).getTime() <= 21 * 86_400_000
}

/** Atualiza preço/estoque de uma edição e propaga para REST e eventos. */
export function updateEdition(nftId: string, editionId: string, patch: { price?: string; available?: number }) {
  const nft = findNft(nftId)
  if (!nft) return null
  const edition = nft.editions.find((e) => e.id === editionId)
  if (!edition) return null
  if (patch.price !== undefined) edition.price = patch.price
  if (patch.available !== undefined) edition.available = Math.max(0, patch.available)
  nft.price = defaultEdition(nft.editions).price
  nft.available = nft.editions.reduce((acc, e) => acc + e.available, 0)
  nft.version += 1
  persist()
  notify({ type: 'nft', nft })
  return nft
}

// ---------------------------------------------------------------------------
// Carrinho
// ---------------------------------------------------------------------------

export function getStoredCart(owner: string): StoredCart {
  const s = db()
  if (!s.carts[owner]) s.carts[owner] = { lines: [], coupon: null, version: 1 }
  return s.carts[owner]
}

export function bumpCart(cart: StoredCart) {
  cart.version += 1
  persist()
}

function couponState(code: string | null): { ok: { code: string; percentOff: number } | null; issue: QuoteIssue | null } {
  if (!code) return { ok: null, issue: null }
  const c = COUPONS[code.toUpperCase()]
  if (!c) return { ok: null, issue: { type: 'COUPON_INVALID', code } }
  if (new Date(c.expiresAt).getTime() < now()) return { ok: null, issue: { type: 'COUPON_EXPIRED', code } }
  return { ok: { code: code.toUpperCase(), percentOff: c.percentOff }, issue: null }
}

export function validateCoupon(code: string) {
  return couponState(code)
}

function summarize(lines: { lineTotal: string }[], coupon: { percentOff: number } | null) {
  const subtotal = add('0', ...lines.map((l) => l.lineTotal))
  const discount = coupon ? percentOf(subtotal, coupon.percentOff) : '0'
  const networkFee = lines.length > 0 ? NETWORK_FEE : '0'
  const total = add(sub(subtotal, discount), networkFee)
  return { subtotal, discount, networkFee, total }
}

/** Monta a representação pública do carrinho (preços sempre da fonte atual). */
export function renderCart(owner: string, { markSeen = false } = {}): Cart {
  const cart = getStoredCart(owner)
  const items: CartItem[] = []
  for (const line of cart.lines) {
    const nft = findNft(line.nftId)
    const edition = nft?.editions.find((e) => e.id === line.editionId)
    if (!nft || !edition) continue
    items.push({
      nftId: nft.id,
      editionId: edition.id,
      quantity: line.quantity,
      name: nft.name,
      tokenId: nft.tokenId,
      image: nft.image,
      editionKind: edition.kind,
      unitPrice: edition.price,
      previousUnitPrice: cmp(line.seenPrice, edition.price) !== 0 ? line.seenPrice : null,
      available: edition.available,
      maxPerOrder: nft.maxPerOrder,
      lineTotal: mul(edition.price, line.quantity),
      nftVersion: nft.version,
    })
    if (markSeen) line.seenPrice = edition.price
  }
  if (markSeen) persist()
  const coupon = couponState(cart.coupon).ok
  return { items, coupon, summary: summarize(items, coupon), version: cart.version }
}

/** Mescla o carrinho do visitante no carrinho do usuário autenticado. */
export function mergeCarts(fromOwner: string, toOwner: string) {
  if (fromOwner === toOwner) return
  const from = db().carts[fromOwner]
  if (!from || from.lines.length === 0) return
  const to = getStoredCart(toOwner)
  for (const line of from.lines) {
    const existing = to.lines.find((l) => l.nftId === line.nftId && l.editionId === line.editionId)
    const nft = findNft(line.nftId)
    const edition = nft?.editions.find((e) => e.id === line.editionId)
    const cap = Math.min(edition?.available ?? 0, nft?.maxPerOrder ?? 0)
    if (existing) existing.quantity = Math.min(cap, existing.quantity + line.quantity)
    else to.lines.push({ ...line, quantity: Math.min(cap, line.quantity) })
  }
  to.lines = to.lines.filter((l) => l.quantity > 0)
  if (!to.coupon && from.coupon) to.coupon = from.coupon
  delete db().carts[fromOwner]
  bumpCart(to)
}

// ---------------------------------------------------------------------------
// Cotação
// ---------------------------------------------------------------------------

export function buildQuote(owner: string): Quote & { owner: string } {
  const cart = getStoredCart(owner)
  const issues: QuoteIssue[] = []
  const lines: QuoteLine[] = []
  for (const line of cart.lines) {
    const nft = findNft(line.nftId)
    const edition = nft?.editions.find((e) => e.id === line.editionId)
    if (!nft || !edition) continue
    if (edition.available === 0) {
      issues.push({ type: 'UNAVAILABLE', nftId: nft.id, editionId: edition.id, name: nft.name })
      continue
    }
    if (edition.available < line.quantity) {
      issues.push({ type: 'INSUFFICIENT', nftId: nft.id, editionId: edition.id, name: nft.name, available: edition.available })
    }
    if (cmp(line.seenPrice, edition.price) !== 0) {
      issues.push({ type: 'PRICE_CHANGED', nftId: nft.id, editionId: edition.id, name: nft.name, previous: line.seenPrice, current: edition.price })
    }
    lines.push({
      nftId: nft.id,
      editionId: edition.id,
      name: nft.name,
      tokenId: nft.tokenId,
      image: nft.image,
      editionKind: edition.kind,
      quantity: line.quantity,
      unitPrice: edition.price,
      lineTotal: mul(edition.price, line.quantity),
    })
  }
  const coupon = couponState(cart.coupon)
  if (coupon.issue) issues.push(coupon.issue)
  const quote = {
    id: uid('qt'),
    owner,
    cartVersion: cart.version,
    lines,
    coupon: coupon.ok,
    issues,
    ...summarize(lines, coupon.ok),
    createdAt: new Date(now()).toISOString(),
    expiresAt: new Date(now() + 10 * 60 * 1000).toISOString(),
  }
  // O cliente viu os preços atuais ao receber a cotação.
  for (const line of cart.lines) {
    const edition = findNft(line.nftId)?.editions.find((e) => e.id === line.editionId)
    if (edition) line.seenPrice = edition.price
  }
  db().quotes[quote.id] = quote
  persist()
  return quote
}

/** Verifica se a cotação ainda corresponde ao estado atual (preço, estoque, cupom). */
export function quoteIsCurrent(quote: Quote & { owner: string }): boolean {
  const cart = getStoredCart(quote.owner)
  if (cart.version !== quote.cartVersion) return false
  if (new Date(quote.expiresAt).getTime() < now()) return false
  if (quote.issues.some((i) => i.type !== 'PRICE_CHANGED')) return false
  for (const line of quote.lines) {
    const edition = findNft(line.nftId)?.editions.find((e) => e.id === line.editionId)
    if (!edition) return false
    if (cmp(edition.price, line.unitPrice) !== 0) return false
    if (edition.available < line.quantity) return false
  }
  return true
}

// ---------------------------------------------------------------------------
// Pedidos
// ---------------------------------------------------------------------------

export function saveOrder(order: Order & { idempotencyKey: string }) {
  db().orders[order.id] = order
  persist()
}

export function scheduleSettlement(orderId: string, delayMs: number, outcome: 'confirm' | 'decline') {
  db().settlements.push({ orderId, settleAt: now() + delayMs, outcome })
  persist()
}

function txHash(): string {
  const hex = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('')
  return `0x${hex}`
}

/** Liquida pedidos pendentes cujo prazo venceu. Idempotente. */
export function settleDueOrders() {
  const s = db()
  const due = s.settlements.filter((st) => st.settleAt <= now())
  if (due.length === 0) return
  s.settlements = s.settlements.filter((st) => st.settleAt > now())
  for (const st of due) {
    const order = s.orders[st.orderId]
    if (!order || order.status !== 'pending') continue
    let outcome = st.outcome
    // Revalida estoque no momento da liquidação.
    if (outcome === 'confirm') {
      for (const line of order.lines) {
        const edition = findNft(line.nftId)?.editions.find((e) => e.id === line.editionId)
        if (!edition || edition.available < line.quantity) outcome = 'decline'
      }
    }
    order.updatedAt = new Date(now()).toISOString()
    order.version += 1
    if (outcome === 'confirm') {
      order.status = 'confirmed'
      order.txHash = txHash()
      order.explorerUrl = `https://etherscan.io/tx/${order.txHash}`
      persist()
      for (const line of order.lines) {
        const edition = findNft(line.nftId)?.editions.find((e) => e.id === line.editionId)
        if (edition) updateEdition(line.nftId, line.editionId, { available: edition.available - line.quantity })
      }
      // Remove do carrinho apenas os itens e quantidades comprados.
      const cart = getStoredCart(`user:${order.userId}`)
      for (const line of order.lines) {
        const cl = cart.lines.find((l) => l.nftId === line.nftId && l.editionId === line.editionId)
        if (cl) cl.quantity -= line.quantity
      }
      cart.lines = cart.lines.filter((l) => l.quantity > 0)
      if (order.coupon && cart.lines.length === 0) cart.coupon = null
      bumpCart(cart)
    } else {
      order.status = 'rejected'
      order.rejectionReason = 'Pagamento recusado pela carteira. Nenhum valor foi debitado.'
      persist()
    }
    notify({ type: 'order', order })
  }
}

export function ownerKey(userId: string | null, guestId: string | null): string | null {
  if (userId) return `user:${userId}`
  if (guestId) return `guest:${guestId}`
  return null
}
