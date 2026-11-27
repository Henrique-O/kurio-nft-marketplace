import { AlertTriangleIcon, RefreshCwIcon, SearchXIcon, WifiOffIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { isApiError } from '@/api/client'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export function ErrorState({
  error,
  onRetry,
  title = 'Não foi possível carregar',
  className,
  retrying,
}: {
  error: unknown
  onRetry?: () => void
  title?: string
  className?: string
  retrying?: boolean
}) {
  const offline = isApiError(error) && (error.code === 'NETWORK_ERROR' || error.code === 'TIMEOUT')
  const Icon = offline ? WifiOffIcon : AlertTriangleIcon
  return (
    <div role="alert" className={cn('flex flex-col items-center gap-3 rounded-lg border border-danger/30 bg-danger/5 px-6 py-10 text-center', className)}>
      <Icon className="size-7 text-danger" aria-hidden />
      <p className="font-bold">{title}</p>
      <p className="max-w-sm text-[12px] text-muted">{error instanceof Error ? error.message : 'Erro inesperado.'}</p>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry} disabled={retrying}>
          <RefreshCwIcon className={cn(retrying && 'animate-spin')} /> Tentar novamente
        </Button>
      )}
    </div>
  )
}

export function EmptyState({ title, description, action, icon }: { title: string; description?: string; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-border px-6 py-12 text-center">
      {icon ?? <SearchXIcon className="size-7 text-subtle" aria-hidden />}
      <p className="font-bold">{title}</p>
      {description && <p className="max-w-sm text-[12px] text-muted">{description}</p>}
      {action}
    </div>
  )
}
