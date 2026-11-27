import { Link } from '@tanstack/react-router'
import { HeartIcon, ShoppingCartIcon, ZoomInIcon } from 'lucide-react'
import type { NftSummary } from '@/api/contracts'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { NftImage } from './nft-image'
import { Price } from './price'

export function NftCard({
  nft,
  favorite,
  onToggleFavorite,
  onQuickAdd,
  priority,
  compact,
}: {
  nft: NftSummary
  favorite?: boolean
  onToggleFavorite?: (nft: NftSummary) => void
  onQuickAdd?: (nft: NftSummary) => void
  priority?: boolean
  compact?: boolean
}) {
  const soldOut = nft.available === 0
  return (
    <article className="group relative flex flex-col gap-2 rounded-lg border border-border bg-surface p-2.5 transition-colors hover:border-border-strong" aria-label={nft.name}>
      <div className="relative">
        <NftImage image={nft.image} alt={`Arte do NFT ${nft.name}`} priority={priority} />
        <div className="absolute left-2 top-2 z-10 flex gap-1">
          {nft.rarity === 'raro' && <Badge>Raro</Badge>}
          {soldOut && <Badge variant="danger">Esgotado</Badge>}
        </div>
        {!compact && (
          <div className="absolute bottom-2 right-2 z-10 flex gap-1.5">
            {onQuickAdd && (
              <button
                type="button"
                onClick={() => onQuickAdd(nft)}
                disabled={soldOut}
                className="flex size-7 items-center justify-center rounded-md bg-background/85 text-foreground hover:bg-primary hover:text-primary-foreground disabled:opacity-40"
                aria-label={`Adicionar ${nft.name} ao carrinho`}
              >
                <ShoppingCartIcon className="size-3.5" />
              </button>
            )}
            {onToggleFavorite && (
              <button
                type="button"
                onClick={() => onToggleFavorite(nft)}
                aria-pressed={favorite}
                className={cn(
                  'flex size-7 items-center justify-center rounded-md bg-background/85 hover:bg-primary hover:text-primary-foreground',
                  favorite ? 'text-accent' : 'text-foreground',
                )}
                aria-label={favorite ? `Remover ${nft.name} dos favoritos` : `Favoritar ${nft.name}`}
              >
                <HeartIcon className={cn('size-3.5', favorite && 'fill-current')} />
              </button>
            )}
            <Link
              to="/nft/$nftId"
              params={{ nftId: nft.id }}
              tabIndex={-1}
              aria-hidden
              className="flex size-7 items-center justify-center rounded-md bg-background/85 text-foreground hover:bg-primary hover:text-primary-foreground"
            >
              <ZoomInIcon className="size-3.5" />
            </Link>
          </div>
        )}
      </div>
      <div className="flex flex-col gap-0.5 px-0.5 pb-0.5">
        <h3 className="truncate text-[12px] font-medium">
          <Link to="/nft/$nftId" params={{ nftId: nft.id }} className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none group-has-[a:focus-visible]:outline">
            {nft.name}
          </Link>
        </h3>
        <Price value={nft.price} original={nft.originalPrice} className="text-[12px]" />
      </div>
    </article>
  )
}

export function NftCardSkeleton() {
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-2.5" aria-hidden>
      <Skeleton className="aspect-square w-full" />
      <Skeleton className="h-3.5 w-3/4" />
      <Skeleton className="h-3.5 w-1/3" />
    </div>
  )
}
