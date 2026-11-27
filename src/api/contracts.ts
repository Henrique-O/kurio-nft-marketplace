/**
 * Contratos REST e de eventos compartilhados entre a interface, a camada de
 * estado (TanStack Query) e os mocks (MSW). Valores em ETH trafegam sempre
 * como strings decimais para preservar a precisão.
 */

/** Valor monetário em ETH representado como string decimal (ex.: "1.19"). */
export type Eth = string

export type NetworkId = 'ethereum' | 'polygon' | 'solana'
export type WalletType = 'metamask' | 'walletconnect' | 'coinbase'
export type EditionKind = '1/1' | '1/10' | '1/50' | 'aberta'
export type CollectionSlug =
  | 'arte-digital'
  | 'fotografia'
  | 'musica'
  | 'arte-3d'
  | 'colecionaveis'
  | 'generativa'
  | 'jogos'
  | 'assinaturas'
  | 'utilidade'

export type CatalogSort = 'recent' | 'price-asc' | 'price-desc' | 'popular'
export type CatalogTab = 'all' | 'new' | 'trending'

/** Chave do asset de imagem (arquivos em /public/nfts/{key}-{w}.webp). */
export type ImageKey = 'emerald-ape' | 'sage-nomad' | 'neon-vessel' | 'golden-signal'

// ---------------------------------------------------------------------------
// Erros
// ---------------------------------------------------------------------------

export type ApiErrorCode =
  | 'VALIDATION_ERROR'
  | 'INVALID_CREDENTIALS'
  | 'SESSION_EXPIRED'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'EMAIL_TAKEN'
  | 'USERNAME_TAKEN'
  | 'AVAILABILITY_CONFLICT'
  | 'QUANTITY_LIMIT'
  | 'COUPON_INVALID'
  | 'COUPON_EXPIRED'
  | 'QUOTE_OUTDATED'
  | 'QUOTE_EXPIRED'
  | 'IDEMPOTENCY_CONFLICT'
  | 'WALLET_REJECTED'
  | 'WALLET_DISCONNECTED'
  | 'TRANSIENT_FAILURE'
  | 'INTERNAL_ERROR'

export interface ApiErrorBody {
  error: {
    code: ApiErrorCode
    message: string
    /** Erros de validação por campo (chave = nome do campo no payload). */
    fields?: Record<string, string>
    /** Dados adicionais (ex.: nova cotação em QUOTE_OUTDATED). */
    details?: unknown
  }
}

// ---------------------------------------------------------------------------
// Sessão e conta
// ---------------------------------------------------------------------------

export interface User {
  id: string
  username: string
  email: string
  displayName: string
  avatarUrl: string | null
}

export interface SessionResponse {
  token: string
  user: User
  /** ISO 8601 */
  expiresAt: string
}

export interface LoginRequest {
  email: string
  password: string
}

export interface RegisterRequest {
  username: string
  email: string
  password: string
}

// ---------------------------------------------------------------------------
// NFTs
// ---------------------------------------------------------------------------

export interface Edition {
  id: string
  kind: EditionKind
  /** Tiragem total (null = aberta). */
  supply: number | null
  /** Unidades ainda disponíveis para compra. */
  available: number
  price: Eth
}

export interface NftSummary {
  id: string
  tokenId: string
  name: string
  image: ImageKey
  collection: CollectionSlug
  network: NetworkId
  /** Preço da edição padrão (mais acessível disponível). */
  price: Eth
  /** Preço anterior quando há desconto. */
  originalPrice: Eth | null
  rarity: 'raro' | null
  /** Soma das unidades disponíveis em todas as edições. */
  available: number
  listedAt: string
  popularity: number
  /** Versão do recurso; incrementada a cada alteração de preço/estoque. */
  version: number
}

export interface Review {
  id: string
  author: string
  rating: number
  comment: string
  createdAt: string
}

export interface NftDetail extends NftSummary {
  description: string
  story: string
  creator: { name: string; handle: string }
  attributes: string[]
  rating: number
  reviewsCount: number
  reviews: Review[]
  contract: string
  royalties: string
  editions: Edition[]
  /** Limite de unidades por pedido para este NFT. */
  maxPerOrder: number
}

export interface CatalogQuery {
  q?: string
  collections?: CollectionSlug[]
  networks?: NetworkId[]
  minPrice?: string
  maxPrice?: string
  sort?: CatalogSort
  tab?: CatalogTab
  page?: number
  pageSize?: number
}

export interface FacetCount<T extends string> {
  value: T
  count: number
}

export interface CatalogResponse {
  items: NftSummary[]
  page: number
  pageSize: number
  total: number
  totalPages: number
  facets: {
    collections: FacetCount<CollectionSlug>[]
    networks: FacetCount<NetworkId>[]
    priceRange: { min: Eth; max: Eth }
  }
}

export interface FeaturedResponse {
  hero: NftSummary[]
  spotlight: NftSummary
}

// ---------------------------------------------------------------------------
// Favoritos
// ---------------------------------------------------------------------------

export interface FavoritesResponse {
  nftIds: string[]
}

// ---------------------------------------------------------------------------
// Carrinho e cotação
// ---------------------------------------------------------------------------

export interface CartItem {
  nftId: string
  editionId: string
  quantity: number
  name: string
  tokenId: string
  image: ImageKey
  editionKind: EditionKind
  unitPrice: Eth
  /** Preço quando o item foi adicionado/visto pela última vez. */
  previousUnitPrice: Eth | null
  available: number
  maxPerOrder: number
  lineTotal: Eth
  nftVersion: number
}

export interface MoneySummary {
  subtotal: Eth
  discount: Eth
  networkFee: Eth
  total: Eth
}

export interface Cart {
  items: CartItem[]
  coupon: { code: string; percentOff: number } | null
  summary: MoneySummary
  version: number
}

export interface AddCartItemRequest {
  nftId: string
  editionId: string
  quantity: number
}

export type QuoteIssue =
  | { type: 'PRICE_CHANGED'; nftId: string; editionId: string; name: string; previous: Eth; current: Eth }
  | { type: 'UNAVAILABLE'; nftId: string; editionId: string; name: string }
  | { type: 'INSUFFICIENT'; nftId: string; editionId: string; name: string; available: number }
  | { type: 'COUPON_INVALID'; code: string }
  | { type: 'COUPON_EXPIRED'; code: string }

export interface QuoteLine {
  nftId: string
  editionId: string
  name: string
  tokenId: string
  image: ImageKey
  editionKind: EditionKind
  quantity: number
  unitPrice: Eth
  lineTotal: Eth
}

export interface Quote extends MoneySummary {
  id: string
  cartVersion: number
  lines: QuoteLine[]
  coupon: { code: string; percentOff: number } | null
  issues: QuoteIssue[]
  createdAt: string
  expiresAt: string
}

// ---------------------------------------------------------------------------
// Pedidos
// ---------------------------------------------------------------------------

export type OrderStatus = 'pending' | 'confirmed' | 'rejected'

export interface CollectorData {
  displayName: string
  username: string
  network: NetworkId
  profileName: string
  walletAddress: string
  secondaryWallet?: string
  walletType: WalletType
  referralCode: string
  email: string
  ensName: string
  note?: string
}

export interface CreateOrderRequest {
  quoteId: string
  walletId: string
  provider: WalletType
  network: NetworkId
  collector: CollectorData
}

export interface Order extends MoneySummary {
  id: string
  userId: string
  status: OrderStatus
  /** Snapshot imutável dos itens no momento da compra. */
  lines: QuoteLine[]
  coupon: { code: string; percentOff: number } | null
  walletLabel: string
  provider: WalletType
  network: NetworkId
  txHash: string | null
  explorerUrl: string | null
  rejectionReason: string | null
  createdAt: string
  updatedAt: string
  version: number
}

// ---------------------------------------------------------------------------
// Perfil e carteiras
// ---------------------------------------------------------------------------

export interface Profile {
  displayName: string
  username: string
  email: string
  ensName: string
  walletNickname: string
  avatarUrl: string | null
}

export type UpdateProfileRequest = Omit<Profile, 'avatarUrl'>

export interface ChangePasswordRequest {
  currentPassword: string
  newPassword: string
}

export interface Wallet {
  id: string
  slot: 'primary' | 'secondary'
  displayName: string
  nickname: string
  network: NetworkId
  profileName: string
  address: string
  ensOrSecondary: string
  type: WalletType
  referralCode: string
  email: string
  ensName: string
  connected: boolean
}

export type WalletInput = Omit<Wallet, 'id' | 'slot' | 'connected'>

export interface WalletsResponse {
  primary: Wallet | null
  secondary: Wallet | null
}

// ---------------------------------------------------------------------------
// Tempo real (Socket.IO)
// ---------------------------------------------------------------------------

export interface RealtimeEnvelope<TType extends string, TData> {
  /** Identidade estável do evento (deduplicação). */
  eventId: string
  type: TType
  resource: { type: 'nft' | 'order'; id: string }
  /** Versão do recurso após a alteração (ordenação/descarte de antigos). */
  version: number
  occurredAt: string
  /** Presente em eventos privados; o cliente descarta se não for o usuário atual. */
  userId?: string
  data: TData
}

export type NftUpdatedEvent = RealtimeEnvelope<
  'nft.updated',
  { nftId: string; price: Eth; available: number; editions: Pick<Edition, 'id' | 'price' | 'available'>[] }
>

export type OrderUpdatedEvent = RealtimeEnvelope<
  'order.updated',
  { orderId: string; status: OrderStatus; txHash: string | null; rejectionReason: string | null }
>

export type RealtimeEvent = NftUpdatedEvent | OrderUpdatedEvent

export const REALTIME_URL = 'wss://realtime.kurio.test'
export const API_BASE_URL = '/api'
