import type { ImageKey } from '@/api/contracts'
import { cn } from '@/lib/utils'

const WIDTHS = [320, 480, 640, 720, 960] as const

export function nftSrc(image: ImageKey, width: (typeof WIDTHS)[number] = 640) {
  return `/nfts/${image}-${width}.webp`
}

/** Imagem responsiva (WebP 320/640/960) com proporção fixa para evitar CLS. */
export function NftImage({
  image,
  alt,
  sizes = '(min-width: 1024px) 240px, (min-width: 768px) 30vw, 45vw',
  priority = false,
  className,
  imgClassName,
}: {
  image: ImageKey
  alt: string
  sizes?: string
  priority?: boolean
  className?: string
  imgClassName?: string
}) {
  return (
    <div className={cn('relative aspect-square overflow-hidden rounded-md bg-cream', className)}>
      <img
        src={nftSrc(image, 640)}
        srcSet={WIDTHS.map((w) => `${nftSrc(image, w)} ${w}w`).join(', ')}
        sizes={sizes}
        alt={alt}
        width={640}
        height={640}
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : 'auto'}
        decoding="async"
        className={cn('size-full object-cover', imgClassName)}
      />
    </div>
  )
}
