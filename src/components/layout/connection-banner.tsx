import { useEffect, useState, useSyncExternalStore } from 'react'
import { WifiOffIcon } from 'lucide-react'
import { realtime } from '@/lib/realtime'

/**
 * Feedback acessível quando a conexão de tempo real cai. Fica fixo (sem
 * deslocar o layout) e só aparece após 1,5s sem conexão, evitando piscar na
 * inicialização.
 */
export function ConnectionBanner() {
  const state = useSyncExternalStore(realtime.subscribeState, realtime.getState, realtime.getState)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (state === 'connected') {
      setVisible(false)
      return
    }
    const t = setTimeout(() => setVisible(true), 1500)
    return () => clearTimeout(t)
  }, [state])

  return (
    <div role="status" aria-live="polite">
      {visible && (
        <p
          data-testid="realtime-offline"
          className="fixed bottom-20 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-full border border-warning/40 bg-surface-2 px-4 py-2 text-[12px] text-warning shadow-xl md:bottom-5"
        >
          <WifiOffIcon className="size-3.5" aria-hidden />
          Tempo real indisponível. Reconectando…
        </p>
      )}
    </div>
  )
}
