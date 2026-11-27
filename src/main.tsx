import './index.css'
import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createQueryClient } from '@/api/queries'
import { markMocksReady } from '@/lib/mocks-ready'
import { buildRouter } from '@/router'

const mocksEnabled = import.meta.env.VITE_ENABLE_MOCKS !== 'false'

/** A camada de mocks é ativada por configuração (VITE_ENABLE_MOCKS) e inclusa no build de demonstração. */
const bootUrl = new URL(window.location.href)
const mockParams = { reset: bootUrl.searchParams.get('mockReset'), scenario: bootUrl.searchParams.get('scenario') }
if (mockParams.reset || mockParams.scenario) {
  bootUrl.searchParams.delete('mockReset')
  bootUrl.searchParams.delete('scenario')
  window.history.replaceState(window.history.state, '', bootUrl.pathname + bootUrl.search + bootUrl.hash)
}

async function enableMocking() {
  if (!mocksEnabled) return
  const { startMocks } = await import('@/mocks/browser')
  await startMocks(mockParams)
}

const queryClient = createQueryClient()
const router = buildRouter(queryClient)

// A interface renderiza imediatamente (skeletons). A camada de mocks começa a
// carregar depois do evento "load" para não competir com os recursos críticos
// da primeira pintura; as requisições aguardam até ela estar pronta.
const afterFirstPaint = () => new Promise<void>((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)))
const startMocking = async () => {
  await document.fonts?.ready
  await afterFirstPaint()
  await enableMocking().finally(markMocksReady)
}
if (document.readyState === 'complete') void startMocking()
else window.addEventListener('load', () => void startMocking(), { once: true })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
)
