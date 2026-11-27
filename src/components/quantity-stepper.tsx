import { MinusIcon, PlusIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

export function QuantityStepper({
  value,
  min = 1,
  max,
  onChange,
  disabled,
  label,
  size = 'md',
}: {
  value: number
  min?: number
  max: number
  onChange: (next: number) => void
  disabled?: boolean
  label: string
  size?: 'sm' | 'md'
}) {
  const btn = cn(
    'flex items-center justify-center rounded-full bg-primary text-primary-foreground disabled:bg-surface-3 disabled:text-subtle',
    size === 'sm' ? 'size-6' : 'size-8',
  )
  return (
    <div className="inline-flex items-center gap-2" role="group" aria-label={label}>
      <button type="button" className={btn} onClick={() => onChange(value - 1)} disabled={disabled || value <= min} aria-label={`Diminuir ${label}`}>
        <MinusIcon className="size-3.5" strokeWidth={3} />
      </button>
      <output className="min-w-6 text-center text-[13px] font-semibold tabular-nums" aria-live="polite" aria-label={`${label}: ${value}`}>
        {value}
      </output>
      <button type="button" className={btn} onClick={() => onChange(value + 1)} disabled={disabled || value >= max} aria-label={`Aumentar ${label}`}>
        <PlusIcon className="size-3.5" strokeWidth={3} />
      </button>
    </div>
  )
}
