import type { Eth } from '@/api/contracts'
import { formatEth } from '@/lib/money'
import { cn } from '@/lib/utils'

export function Price({ value, original, className }: { value: Eth; original?: Eth | null; className?: string }) {
  return (
    <span className={cn('inline-flex items-baseline gap-2', className)}>
      <span className="font-bold text-accent">{formatEth(value)}</span>
      {original && (
        <span className="text-[12px] text-subtle line-through">
          <span className="sr-only">Preço anterior: </span>
          {formatEth(original)}
        </span>
      )}
    </span>
  )
}
