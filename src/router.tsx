import type { QueryClient } from '@tanstack/react-query'
import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  lazyRouteComponent,
  Outlet,
  redirect,
} from '@tanstack/react-router'
import type { CatalogSort, CatalogTab, CollectionSlug, NetworkId } from '@/api/contracts'
import { keys } from '@/api/queries'
import { api } from '@/api/endpoints'
import { RootLayout } from '@/components/layout/root-layout'
import { HomePage } from '@/pages/home'
import { NotFoundPage } from '@/pages/not-found'
import { COLLECTION_ORDER, NETWORK_ORDER } from '@/lib/labels'
import { sessionStore } from '@/lib/session'

export interface RouterContext {
  queryClient: QueryClient
}

const PRICE_RE = /^\d+(\.\d{1,6})?$/
const SORTS: CatalogSort[] = ['recent', 'price-asc', 'price-desc', 'popular']
const TABS: CatalogTab[] = ['all', 'new', 'trending']

export interface CatalogSearch {
  q?: string
  collections?: CollectionSlug[]
  networks?: NetworkId[]
  minPrice?: string
  maxPrice?: string
  sort?: CatalogSort
  tab?: CatalogTab
  page?: number
}

const str = (v: unknown) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : undefined)
const oneOf = <T extends string>(v: unknown, allowed: readonly T[]) => (allowed.includes(v as T) ? (v as T) : undefined)
const listOf = <T extends string>(v: unknown, allowed: readonly T[]) => {
  const arr = (Array.isArray(v) ? v : typeof v === 'string' ? v.split(',') : []).filter((x): x is T => allowed.includes(x as T))
  return arr.length ? [...new Set(arr)] : undefined
}

/**
 * Estado do catálogo na URL: sobrevive a refresh e navegação pelo histórico.
 * Valores inválidos são descartados (a URL nunca quebra a tela).
 */
export function validateCatalogSearch(search: Record<string, unknown>): CatalogSearch {
  const q = str(search.q)?.trim().slice(0, 80)
  const minPrice = str(search.minPrice)
  const maxPrice = str(search.maxPrice)
  const page = Number(search.page)
  return {
    q: q || undefined,
    collections: listOf(search.collections, COLLECTION_ORDER),
    networks: listOf(search.networks, NETWORK_ORDER),
    minPrice: minPrice && PRICE_RE.test(minPrice) ? minPrice : undefined,
    maxPrice: maxPrice && PRICE_RE.test(maxPrice) ? maxPrice : undefined,
    sort: oneOf(search.sort, SORTS),
    tab: oneOf(search.tab, TABS),
    page: Number.isInteger(page) && page >= 1 && page <= 999 ? page : undefined,
  }
}

function validateRedirectSearch(search: Record<string, unknown>): { redirect?: string; reason?: 'expired' | 'checkout' } {
  const redirect = str(search.redirect)
  return {
    // Apenas caminhos internos (evita open redirect).
    redirect: redirect && redirect.startsWith('/') && !redirect.startsWith('//') ? redirect : undefined,
    reason: oneOf(search.reason, ['expired', 'checkout'] as const),
  }
}

const rootRoute = createRootRouteWithContext<RouterContext>()({
  component: RootLayout,
  notFoundComponent: () => <NotFoundPage />,
})

const homeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  validateSearch: validateCatalogSearch,
  // Página de entrada: no bundle inicial para não adicionar um salto de rede ao LCP.
  component: HomePage,
})

const nftRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/nft/$nftId',
  loader: ({ context, params }) => {
    // Pré-carrega sem bloquear a navegação (o componente exibe skeleton).
    void context.queryClient.prefetchQuery({ queryKey: keys.nft(params.nftId), queryFn: () => api.nfts.detail(params.nftId) })
  },
  component: lazyRouteComponent(() => import('@/pages/nft-detail'), 'NftDetailPage'),
})

const cartRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/carrinho',
  component: lazyRouteComponent(() => import('@/pages/cart'), 'CartPage'),
})

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/entrar',
  validateSearch: validateRedirectSearch,
  component: lazyRouteComponent(() => import('@/pages/auth'), 'LoginPage'),
})

const registerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/cadastro',
  validateSearch: validateRedirectSearch,
  component: lazyRouteComponent(() => import('@/pages/auth'), 'RegisterPage'),
})

/** Rotas privadas: exigem sessão; caso contrário, vão ao login preservando o destino. */
const authRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: 'auth',
  beforeLoad: ({ location }) => {
    if (!sessionStore.get()) {
      throw redirect({ to: '/entrar', search: { redirect: location.href } })
    }
  },
  component: Outlet,
})

const checkoutRoute = createRoute({
  getParentRoute: () => authRoute,
  path: '/pagamento',
  component: lazyRouteComponent(() => import('@/pages/checkout'), 'CheckoutPage'),
})

const orderRoute = createRoute({
  getParentRoute: () => authRoute,
  path: '/pedido/$orderId',
  component: lazyRouteComponent(() => import('@/pages/order'), 'OrderPage'),
})

const profileLayoutRoute = createRoute({
  getParentRoute: () => authRoute,
  path: '/perfil',
  component: lazyRouteComponent(() => import('@/pages/profile/layout'), 'ProfileLayout'),
})

const profileIndexRoute = createRoute({
  getParentRoute: () => profileLayoutRoute,
  path: '/',
  component: lazyRouteComponent(() => import('@/pages/profile/profile-data'), 'ProfileDataPage'),
})

const walletsRoute = createRoute({
  getParentRoute: () => profileLayoutRoute,
  path: '/carteiras',
  component: lazyRouteComponent(() => import('@/pages/profile/wallets'), 'WalletsPage'),
})

const favoritesRoute = createRoute({
  getParentRoute: () => profileLayoutRoute,
  path: '/favoritos',
  component: lazyRouteComponent(() => import('@/pages/profile/favorites'), 'FavoritesPage'),
})

const routeTree = rootRoute.addChildren([
  homeRoute,
  nftRoute,
  cartRoute,
  loginRoute,
  registerRoute,
  authRoute.addChildren([checkoutRoute, orderRoute, profileLayoutRoute.addChildren([profileIndexRoute, walletsRoute, favoritesRoute])]),
])

export function buildRouter(queryClient: QueryClient) {
  return createRouter({
    routeTree,
    context: { queryClient },
    defaultPreload: 'intent',
    defaultPreloadStaleTime: 0,
    scrollRestoration: true,
    defaultNotFoundComponent: () => <NotFoundPage />,
  })
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof buildRouter>
  }
}
