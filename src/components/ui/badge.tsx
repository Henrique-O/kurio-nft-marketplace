import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const badgeVariants = cva('inline-flex items-center gap-1 rounded-sm px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide', {
  variants: {
    variant: {
      default: 'bg-primary text-primary-foreground',
      outline: 'border border-primary/60 text-accent',
      muted: 'bg-surface-3 text-muted',
      success: 'bg-success/15 text-success border border-success/40',
      warning: 'bg-warning/15 text-warning border border-warning/40',
      danger: 'bg-danger/15 text-danger border border-danger/40',
    },
  },
  defaultVariants: { variant: 'default' },
})

function Badge({ className, variant, ...props }: React.ComponentProps<'span'> & VariantProps<typeof badgeVariants>) {
  return <span data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />
}

export { Badge }
