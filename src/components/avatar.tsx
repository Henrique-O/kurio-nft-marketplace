import { cn } from '@/lib/utils'

export function Avatar({ name, src, size = 40, className }: { name: string; src: string | null | undefined; size?: number; className?: string }) {
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('')
  return (
    <span
      className={cn('inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary text-[12px] font-bold text-primary-foreground', className)}
      style={{ width: size, height: size }}
    >
      {src ? <img src={src} alt="" width={size} height={size} className="size-full object-cover" /> : <span aria-hidden>{initials || '?'}</span>}
    </span>
  )
}
