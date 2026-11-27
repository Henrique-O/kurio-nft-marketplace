import {
  keepPreviousData,
  QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryKey,
} from '@tanstack/react-query'
import { toast } from 'sonner'
import { getGuestId, sessionStore, useSession } from '@/lib/session'
import { ApiError, isApiError } from './client'
import type { Cart, CatalogQuery, FavoritesResponse, LoginRequest, Order, Profile, RegisterRequest, WalletInput, WalletsResponse } from './contracts'
import { api } from './endpoints'

/**
 * Política de cache (ver ARCHITECTURE.md):
 * - catálogo/detalhe: staleTime 30s, refetch em foco e após reconexão do socket;
 * - dados privados: chaveados por usuário (['user', id, ...]) e removidos no logout;
 * - retries apenas para falhas transitórias (rede/timeout/5xx), até 2 vezes com backoff;
 * - mutations não fazem retry automático (evita duplicidade); pedidos usam idempotência.
 */
export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        gcTime: 5 * 60_000,
        retry: (count, error) => isApiError(error) && error.isTransient && count < 2,
        retryDelay: (attempt) => Math.min(400 * 2 ** attempt, 3_000),
        refetchOnWindowFocus: true,
      },
      mutations: { retry: false },
    },
  })
}

export const keys = {
  catalog: (q: CatalogQuery) => ['nfts', 'list', q] as const,
  catalogAll: ['nfts', 'list'] as const,
  featured: ['nfts', 'featured'] as const,
  nft: (id: string) => ['nfts', 'detail', id] as const,
  cart: (owner: string) => ['cart', owner] as const,
  favorites: (userId: string) => ['user', userId, 'favorites'] as const,
  profile: (userId: string) => ['user', userId, 'profile'] as const,
  wallets: (userId: string) => ['user', userId, 'wallets'] as const,
  order: (userId: string, id: string) => ['user', userId, 'order', id] as const,
}

export function cartOwnerKey(userId: string | null | undefined) {
  return userId ? `user:${userId}` : `guest:${getGuestId()}`
}

// ---------------------------------------------------------------- catálogo

export function useCatalog(q: CatalogQuery) {
  return useQuery({
    queryKey: keys.catalog(q),
    queryFn: ({ signal }) => api.nfts.list(q, { signal }),
    placeholderData: keepPreviousData,
  })
}

export function useFeatured() {
  return useQuery({ queryKey: keys.featured, queryFn: ({ signal }) => api.nfts.featured({ signal }) })
}

export function useNft(id: string) {
  return useQuery({
    queryKey: keys.nft(id),
    queryFn: ({ signal }) => api.nfts.detail(id, { signal }),
    retry: (count, error) => isApiError(error) && error.isTransient && count < 2,
  })
}

// --------------------------------------------------------------- favoritos

export function useFavorites() {
  const session = useSession()
  const userId = session?.user.id
  return useQuery({
    queryKey: keys.favorites(userId ?? 'anon'),
    queryFn: ({ signal }) => api.favorites.list({ signal }),
    enabled: Boolean(userId),
  })
}

/** Favoritar com atualização otimista e rollback em caso de falha. */
export function useToggleFavorite() {
  const qc = useQueryClient()
  const session = useSession()
  const userId = session?.user.id ?? 'anon'
  return useMutation({
    mutationFn: ({ nftId, favorite }: { nftId: string; favorite: boolean }) =>
      favorite ? api.favorites.add(nftId) : api.favorites.remove(nftId),
    onMutate: async ({ nftId, favorite }) => {
      const key = keys.favorites(userId)
      await qc.cancelQueries({ queryKey: key })
      const previous = qc.getQueryData<FavoritesResponse>(key)
      const ids = new Set(previous?.nftIds ?? [])
      if (favorite) ids.add(nftId)
      else ids.delete(nftId)
      qc.setQueryData<FavoritesResponse>(key, { nftIds: [...ids] })
      return { previous, key }
    },
    onError: (error, { favorite }, ctx) => {
      if (ctx) qc.setQueryData(ctx.key, ctx.previous)
      toast.error(favorite ? 'Não foi possível favoritar' : 'Não foi possível remover dos favoritos', {
        description: `${error.message} O estado anterior foi restaurado.`,
      })
    },
    onSuccess: (data, { favorite }) => {
      qc.setQueryData(keys.favorites(userId), data)
      toast.success(favorite ? 'Adicionado aos favoritos' : 'Removido dos favoritos')
    },
    onSettled: () => qc.invalidateQueries({ queryKey: keys.favorites(userId) }),
  })
}

// ---------------------------------------------------------------- carrinho

export function useCart() {
  const session = useSession()
  const owner = cartOwnerKey(session?.user.id)
  return useQuery({ queryKey: keys.cart(owner), queryFn: ({ signal }) => api.cart.get({ signal }) })
}

function useCartMutation<TVars>(fn: (vars: TVars) => Promise<Cart>, opts: { success?: (vars: TVars) => string } = {}) {
  const qc = useQueryClient()
  const session = useSession()
  const owner = cartOwnerKey(session?.user.id)
  return useMutation({
    mutationFn: fn,
    onSuccess: (cart, vars) => {
      qc.setQueryData(keys.cart(owner), cart)
      if (opts.success) toast.success(opts.success(vars))
    },
    onError: (error) => {
      // Conflitos de disponibilidade: o carrinho pode estar desatualizado.
      if (isApiError(error) && (error.status === 409 || error.status === 404)) qc.invalidateQueries({ queryKey: keys.cart(owner) })
    },
  })
}

export function useAddToCart() {
  return useCartMutation((v: { nftId: string; editionId: string; quantity: number; name: string }) =>
    api.cart.add({ nftId: v.nftId, editionId: v.editionId, quantity: v.quantity }),
  )
}

export function useUpdateCartItem() {
  return useCartMutation((v: { nftId: string; editionId: string; quantity: number }) => api.cart.update(v.nftId, v.editionId, v.quantity))
}

export function useRemoveCartItem() {
  return useCartMutation((v: { nftId: string; editionId: string; name: string }) => api.cart.remove(v.nftId, v.editionId), {
    success: (v) => `${v.name} removido do carrinho`,
  })
}

export function useApplyCoupon() {
  return useCartMutation((code: string) => api.cart.applyCoupon(code), { success: (c) => `Cupom ${c.toUpperCase()} aplicado` })
}

export function useRemoveCoupon() {
  return useCartMutation(() => api.cart.removeCoupon(), { success: () => 'Cupom removido' })
}

// ------------------------------------------------------------------ sessão

async function afterAuth(qc: QueryClient) {
  // O carrinho do visitante foi mesclado no servidor; descarta o cache local dele.
  qc.removeQueries({ queryKey: keys.cart(`guest:${getGuestId()}`) })
  await qc.invalidateQueries({ queryKey: ['cart'] })
}

export function useLogin() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: LoginRequest) => api.auth.login(body),
    onSuccess: async (res) => {
      sessionStore.set({ token: res.token, user: res.user, expiresAt: res.expiresAt })
      await afterAuth(qc)
    },
  })
}

export function useRegister() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: RegisterRequest) => api.auth.register(body),
    onSuccess: async (res) => {
      sessionStore.set({ token: res.token, user: res.user, expiresAt: res.expiresAt })
      await afterAuth(qc)
    },
  })
}

export function useLogout() {
  return useMutation({
    mutationFn: async () => {
      try {
        await api.auth.logout()
      } catch {
        /* encerra localmente mesmo se a API falhar */
      }
    },
    onSettled: () => sessionStore.end('logout'),
  })
}

/** Remove do cache todos os dados privados do usuário que saiu. */
export function clearPrivateData(qc: QueryClient, userId: string) {
  qc.removeQueries({ queryKey: ['user', userId] })
  qc.removeQueries({ queryKey: keys.cart(`user:${userId}`) })
}

// ------------------------------------------------------------ perfil/carteiras

export function useProfile() {
  const session = useSession()
  const userId = session?.user.id ?? 'anon'
  return useQuery({ queryKey: keys.profile(userId), queryFn: ({ signal }) => api.profile.get({ signal }), enabled: Boolean(session) })
}

function useProfileMutation<TVars>(fn: (vars: TVars) => Promise<Profile>, message: string) {
  const qc = useQueryClient()
  const session = useSession()
  const userId = session?.user.id ?? 'anon'
  return useMutation({
    mutationFn: fn,
    onSuccess: (profile) => {
      qc.setQueryData(keys.profile(userId), profile)
      sessionStore.updateUser({ displayName: profile.displayName, username: profile.username, email: profile.email, avatarUrl: profile.avatarUrl })
      toast.success(message)
    },
  })
}

export const useUpdateProfile = () => useProfileMutation(api.profile.update, 'Perfil atualizado')
export const useUploadAvatar = () => useProfileMutation(api.profile.uploadAvatar, 'Avatar atualizado')
export const useRemoveAvatar = () => useProfileMutation(() => api.profile.removeAvatar(), 'Avatar removido')

export function useChangePassword() {
  return useMutation({ mutationFn: api.profile.changePassword, onSuccess: () => toast.success('Senha alterada com sucesso') })
}

export function useWallets() {
  const session = useSession()
  const userId = session?.user.id ?? 'anon'
  return useQuery({ queryKey: keys.wallets(userId), queryFn: ({ signal }) => api.wallets.get({ signal }), enabled: Boolean(session) })
}

export function useSaveWallet() {
  const qc = useQueryClient()
  const session = useSession()
  const userId = session?.user.id ?? 'anon'
  return useMutation({
    mutationFn: ({ slot, body }: { slot: 'primary' | 'secondary'; body: WalletInput }) => api.wallets.save(slot, body),
    onSuccess: (wallet) => {
      qc.setQueryData<WalletsResponse>(keys.wallets(userId), (old) => ({ primary: null, secondary: null, ...old, [wallet.slot]: wallet }))
      toast.success(wallet.slot === 'primary' ? 'Carteira principal salva' : 'Carteira secundária salva')
    },
  })
}

export function useWalletConnection() {
  const qc = useQueryClient()
  const session = useSession()
  const userId = session?.user.id ?? 'anon'
  return useMutation({
    mutationFn: ({ id, connect }: { id: string; connect: boolean }) => (connect ? api.wallets.connect(id) : api.wallets.disconnect(id)),
    onSuccess: (wallet) => {
      qc.setQueryData<WalletsResponse>(keys.wallets(userId), (old) => ({ primary: null, secondary: null, ...old, [wallet.slot]: wallet }))
      toast.success(wallet.connected ? `Carteira ${wallet.nickname} conectada` : `Carteira ${wallet.nickname} desconectada`)
    },
    onError: (error) => toast.error('Conexão da carteira não concluída', { description: error.message }),
  })
}

// ------------------------------------------------------------------ pedidos

export function useOrder(id: string) {
  const session = useSession()
  const userId = session?.user.id ?? 'anon'
  return useQuery({
    queryKey: keys.order(userId, id),
    queryFn: ({ signal }) => api.orders.get(id, { signal }),
    enabled: Boolean(session),
    // Fallback ao tempo real: consulta periódica enquanto o pedido estiver pendente.
    refetchInterval: (q) => (q.state.data?.status === 'pending' ? 5_000 : false),
    retry: (count, error) => isApiError(error) && error.isTransient && count < 3,
  })
}

export function setOrderData(qc: QueryClient, userId: string, order: Order) {
  qc.setQueryData(keys.order(userId, order.id), order)
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error) return error.message
  return 'Algo deu errado.'
}

export type { QueryKey }
