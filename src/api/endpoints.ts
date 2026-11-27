import type {
  AddCartItemRequest,
  Cart,
  CatalogQuery,
  CatalogResponse,
  ChangePasswordRequest,
  CreateOrderRequest,
  FavoritesResponse,
  FeaturedResponse,
  LoginRequest,
  NftDetail,
  Order,
  Profile,
  Quote,
  RegisterRequest,
  SessionResponse,
  UpdateProfileRequest,
  User,
  Wallet,
  WalletInput,
  WalletsResponse,
} from './contracts'
import { request } from './client'

type Opts = { signal?: AbortSignal }

export const api = {
  auth: {
    login: (body: LoginRequest) => request<SessionResponse>({ method: 'POST', url: '/auth/login', data: body }),
    register: (body: RegisterRequest) => request<SessionResponse>({ method: 'POST', url: '/auth/register', data: body }),
    session: (o?: Opts) => request<{ user: User; expiresAt: string }>({ url: '/auth/session', signal: o?.signal }),
    logout: () => request<void>({ method: 'POST', url: '/auth/logout' }),
  },
  nfts: {
    list: (q: CatalogQuery, o?: Opts) =>
      request<CatalogResponse>({
        url: '/nfts',
        signal: o?.signal,
        params: {
          q: q.q || undefined,
          collections: q.collections?.length ? q.collections.join(',') : undefined,
          networks: q.networks?.length ? q.networks.join(',') : undefined,
          minPrice: q.minPrice || undefined,
          maxPrice: q.maxPrice || undefined,
          sort: q.sort,
          tab: q.tab,
          page: q.page,
          pageSize: q.pageSize,
        },
      }),
    featured: (o?: Opts) => request<FeaturedResponse>({ url: '/nfts/featured', signal: o?.signal }),
    detail: (id: string, o?: Opts) => request<NftDetail>({ url: `/nfts/${encodeURIComponent(id)}`, signal: o?.signal }),
  },
  favorites: {
    list: (o?: Opts) => request<FavoritesResponse>({ url: '/favorites', signal: o?.signal }),
    add: (nftId: string) => request<FavoritesResponse>({ method: 'PUT', url: `/favorites/${nftId}` }),
    remove: (nftId: string) => request<FavoritesResponse>({ method: 'DELETE', url: `/favorites/${nftId}` }),
  },
  cart: {
    get: (o?: Opts) => request<Cart>({ url: '/cart', signal: o?.signal }),
    add: (body: AddCartItemRequest) => request<Cart>({ method: 'POST', url: '/cart/items', data: body }),
    update: (nftId: string, editionId: string, quantity: number) =>
      request<Cart>({ method: 'PATCH', url: `/cart/items/${nftId}/${editionId}`, data: { quantity } }),
    remove: (nftId: string, editionId: string) => request<Cart>({ method: 'DELETE', url: `/cart/items/${nftId}/${editionId}` }),
    applyCoupon: (code: string) => request<Cart>({ method: 'PUT', url: '/cart/coupon', data: { code } }),
    removeCoupon: () => request<Cart>({ method: 'DELETE', url: '/cart/coupon' }),
  },
  quote: {
    create: () => request<Quote>({ method: 'POST', url: '/quote' }),
  },
  orders: {
    create: (body: CreateOrderRequest, idempotencyKey: string) =>
      request<Order>({ method: 'POST', url: '/orders', data: body, headers: { 'Idempotency-Key': idempotencyKey }, timeout: 6_000 }),
    get: (id: string, o?: Opts) => request<Order>({ url: `/orders/${id}`, signal: o?.signal }),
  },
  profile: {
    get: (o?: Opts) => request<Profile>({ url: '/profile', signal: o?.signal }),
    update: (body: UpdateProfileRequest) => request<Profile>({ method: 'PATCH', url: '/profile', data: body }),
    uploadAvatar: (dataUrl: string) => request<Profile>({ method: 'POST', url: '/profile/avatar', data: { dataUrl } }),
    removeAvatar: () => request<Profile>({ method: 'DELETE', url: '/profile/avatar' }),
    changePassword: (body: ChangePasswordRequest) => request<void>({ method: 'POST', url: '/profile/password', data: body }),
  },
  wallets: {
    get: (o?: Opts) => request<WalletsResponse>({ url: '/wallets', signal: o?.signal }),
    save: (slot: 'primary' | 'secondary', body: WalletInput) => request<Wallet>({ method: 'PUT', url: `/wallets/${slot}`, data: body }),
    connect: (id: string) => request<Wallet>({ method: 'POST', url: `/wallets/${id}/connect` }),
    disconnect: (id: string) => request<Wallet>({ method: 'POST', url: `/wallets/${id}/disconnect` }),
  },
}
