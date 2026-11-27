import { useQueryClient } from '@tanstack/react-query'
import { Outlet, useRouter, useRouterState } from '@tanstack/react-router'
import { lazy, Suspense, useEffect } from 'react'
import { toast } from 'sonner'
import { clearPrivateData } from '@/api/queries'
import { Toaster } from '@/components/ui/sonner'
import { realtime } from '@/lib/realtime'
import { sessionStore } from '@/lib/session'
import { ConnectionBanner } from './connection-banner'
import { Footer } from './footer'
import { Header } from './header'
import { MobileNav } from './mobile-nav'

const ScenarioPanel = lazy(() => import('@/mocks/scenario-panel'))
const showScenarioPanel = import.meta.env.VITE_ENABLE_MOCKS !== 'false'
const PRIVATE_PREFIXES = ['/pagamento', '/pedido', '/perfil']

export function RootLayout() {
  const qc = useQueryClient()
  const router = useRouter()
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const isAuthPage = pathname === '/entrar' || pathname === '/cadastro'

  // Conexão de tempo real ligada ao ciclo de vida da aplicação.
  useEffect(() => {
    realtime.start(qc)
    return () => realtime.stop()
  }, [qc])

  // Logout, expiração e troca de usuário: limpa dados privados e subscriptions.
  useEffect(() => {
    const offEnd = sessionStore.onEnd((reason, previous) => {
      clearPrivateData(qc, previous.user.id)
      realtime.resetSessionState()
      const { location } = router.state
      const isPrivate = PRIVATE_PREFIXES.some((p) => location.pathname.startsWith(p))
      if (reason === 'expired') {
        toast.warning('Sua sessão expirou', { description: 'Entre novamente para continuar de onde parou.' })
        if (isPrivate) void router.navigate({ to: '/entrar', search: { redirect: location.href, reason: 'expired' } })
      } else if (reason === 'logout') {
        if (isPrivate) void router.navigate({ to: '/' })
      }
    })
    const offChange = sessionStore.subscribe(() => realtime.joinSession())
    return () => {
      offEnd()
      offChange()
    }
  }, [qc, router])

  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#conteudo" className="sr-only-focusable fixed left-2 top-2 z-[60] rounded-md bg-primary px-3 py-2 text-primary-foreground">
        Pular para o conteúdo
      </a>
      <Header />
      <ConnectionBanner />
      <main id="conteudo" tabIndex={-1} className="min-h-[calc(100dvh-56px)] flex-1 pb-20 outline-none md:pb-0">
        <Outlet />
      </main>
      {!isAuthPage && <Footer />}
      <MobileNav />
      <Toaster />
      {showScenarioPanel && (
        <Suspense fallback={null}>
          <ScenarioPanel />
        </Suspense>
      )}
    </div>
  )
}
