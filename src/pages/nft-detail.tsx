import { getRouteApi, Link, useNavigate, useRouter } from '@tanstack/react-router'
import { ChevronLeftIcon, HeartIcon, Link2Icon, ShoppingCartIcon, StarIcon, ZoomInIcon } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { isApiError } from '@/api/client'
import type { Edition, NftDetail } from '@/api/contracts'
import { errorMessage, useAddToCart, useCart, useCatalog } from '@/api/queries'
import { useNft } from '@/api/queries'
import { FacebookIcon, XBrandIcon } from '@/components/brand-icons'
import { NftCard, NftCardSkeleton } from '@/components/nft-card'
import { NftImage, nftSrc } from '@/components/nft-image'
import { QuantityStepper } from '@/components/quantity-stepper'
import { ErrorState } from '@/components/states'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { defaultEditionOf } from '@/features/catalog/editions'
import { useNftActions } from '@/features/catalog/use-nft-actions'
import { COLLECTION_LABELS, EDITION_LABELS, NETWORK_LABELS } from '@/lib/labels'
import { cmp, formatEth } from '@/lib/money'
import { cn } from '@/lib/utils'
import { NotFoundPage } from './not-found'

const route = getRouteApi('/nft/$nftId')

const VIEWS = [
  { label: 'Obra completa', className: '' },
  { label: 'Detalhe do rosto', className: 'scale-[1.7] origin-[50%_35%]' },
  { label: 'Detalhe do figurino', className: 'scale-[1.6] origin-[50%_95%]' },
  { label: 'Detalhe do fundo', className: 'scale-[1.4] origin-[15%_20%]' },
]

export function NftDetailPage() {
  const { nftId } = route.useParams()
  const nft = useNft(nftId)

  useEffect(() => {
    if (nft.data) document.title = `${nft.data.name} — Kurio`
  }, [nft.data])

  if (nft.isError && isApiError(nft.error) && nft.error.status === 404) {
    return <NotFoundPage title="NFT não encontrado" description="Este NFT não existe ou foi removido do catálogo. Explore outras obras disponíveis." />
  }
  return (
    <div className="container-page py-4 md:py-6">
      <nav aria-label="Trilha de navegação" className="mb-4 hidden text-[12px] md:block">
        <ol className="flex gap-1.5 text-foreground/85">
          <li>
            <Link to="/" className="hover:text-accent">
              Início
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li>
            <Link to="/" hash="catalogo" className="hover:text-accent">
              Mercado
            </Link>
          </li>
          {nft.data && (
            <>
              <li aria-hidden>/</li>
              <li aria-current="page" className="text-muted">
                {nft.data.name}
              </li>
            </>
          )}
        </ol>
      </nav>
      {nft.isError ? (
        <ErrorState error={nft.error} onRetry={() => nft.refetch()} retrying={nft.isFetching} title="Não foi possível carregar o NFT" />
      ) : nft.data ? (
        <DetailView nft={nft.data} />
      ) : (
        <DetailSkeleton />
      )}
    </div>
  )
}

function DetailSkeleton() {
  return (
    <div className="grid gap-6 md:grid-cols-[1fr_1fr]" data-testid="detail-skeleton" aria-busy="true">
      <div className="grid grid-cols-[64px_1fr] gap-3 max-md:grid-cols-1">
        <div className="hidden flex-col gap-3 md:flex">
          {VIEWS.map((v) => (
            <Skeleton key={v.label} className="aspect-square" />
          ))}
        </div>
        <Skeleton className="aspect-square w-full" />
      </div>
      <div className="flex flex-col gap-3">
        <Skeleton className="h-7 w-2/3" />
        <Skeleton className="h-5 w-1/4" />
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-8 w-1/2" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    </div>
  )
}

function DetailView({ nft }: { nft: NftDetail }) {
  const navigate = useNavigate()
  const router = useRouter()
  const add = useAddToCart()
  const cart = useCart()
  const { favIds, toggleFavorite } = useNftActions()
  const [view, setView] = useState(0)
  const [zoom, setZoom] = useState(false)
  const initialEdition = useMemo(() => defaultEditionOf(nft.editions), [nft.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const [editionId, setEditionId] = useState(initialEdition?.id ?? '')
  const edition: Edition | undefined = nft.editions.find((e) => e.id === editionId) ?? initialEdition
  const inCart = cart.data?.items.find((i) => i.nftId === nft.id && i.editionId === edition?.id)?.quantity ?? 0
  const maxQty = edition ? Math.max(0, Math.min(edition.available, nft.maxPerOrder) - inCart) : 0
  const [qty, setQty] = useState(1)
  const favorite = favIds.has(nft.id)

  useEffect(() => {
    setQty((q) => Math.max(1, Math.min(q, maxQty || 1)))
  }, [maxQty])

  // Aviso acessível quando o preço muda em tempo real.
  const lastPrice = useRef(edition?.price)
  const [priceNotice, setPriceNotice] = useState<string | null>(null)
  useEffect(() => {
    if (edition && lastPrice.current && cmp(lastPrice.current, edition.price) !== 0) {
      setPriceNotice(`Preço atualizado: ${formatEth(lastPrice.current)} → ${formatEth(edition.price)}`)
    }
    lastPrice.current = edition?.price
  }, [edition?.price]) // eslint-disable-line react-hooks/exhaustive-deps

  const unavailable = !edition || edition.available === 0
  const limitReached = !unavailable && maxQty === 0

  const addToCart = async (goToCart: boolean) => {
    if (!edition) return
    try {
      await add.mutateAsync({ nftId: nft.id, editionId: edition.id, quantity: qty, name: nft.name })
      if (goToCart) void navigate({ to: '/carrinho' })
      else
        toast.success(`${nft.name} adicionado ao carrinho`, {
          description: `${qty}× edição ${edition.kind}`,
          action: { label: 'Ver carrinho', onClick: () => navigate({ to: '/carrinho' }) },
        })
    } catch (e) {
      toast.error('Não foi possível adicionar ao carrinho', { description: errorMessage(e) })
    }
  }

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      toast.success('Link copiado')
    } catch {
      toast.error('Não foi possível copiar o link')
    }
  }

  const shareUrl = encodeURIComponent(typeof window !== 'undefined' ? window.location.href : '')

  return (
    <>
      <div className="grid gap-6 md:grid-cols-[1fr_1fr] md:gap-8">
        {/* Galeria */}
        <div className="grid gap-3 md:grid-cols-[64px_1fr]">
          <div className="order-2 flex gap-3 md:order-1 md:flex-col" role="group" aria-label="Galeria de visualizações">
            {VIEWS.map((v, i) => (
              <button
                key={v.label}
                type="button"
                onClick={() => setView(i)}
                aria-pressed={view === i}
                aria-label={v.label}
                className={cn('w-16 overflow-hidden rounded-md border-2', view === i ? 'border-primary' : 'border-transparent opacity-80 hover:opacity-100')}
              >
                <NftImage image={nft.image} alt="" sizes="64px" imgClassName={v.className} />
              </button>
            ))}
          </div>
          <div className="relative order-1 md:order-2">
            <div className="absolute left-3 right-3 top-3 z-10 flex justify-between md:hidden">
              <Button variant="secondary" size="icon-sm" onClick={() => router.history.back()} aria-label="Voltar">
                <ChevronLeftIcon />
              </Button>
              <Button variant="secondary" size="icon-sm" onClick={() => toggleFavorite(nft)} aria-pressed={favorite} aria-label={favorite ? 'Remover dos favoritos' : 'Favoritar'}>
                <HeartIcon className={cn(favorite && 'fill-current text-accent')} />
              </Button>
            </div>
            <div className="rounded-lg border border-border bg-surface p-3">
              <NftImage image={nft.image} alt={`Arte do NFT ${nft.name}`} priority sizes="(min-width: 768px) 460px, 92vw" imgClassName={cn('transition-transform', VIEWS[view].className)} />
            </div>
            <Button variant="secondary" size="icon-sm" className="absolute bottom-5 right-5 md:bottom-auto md:top-5" onClick={() => setZoom(true)} aria-label="Ampliar imagem">
              <ZoomInIcon />
            </Button>
          </div>
        </div>

        {/* Informações */}
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h1 className="text-[20px] font-bold md:text-[24px]">{nft.name}</h1>
            {nft.rarity === 'raro' && <Badge>Raro</Badge>}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[18px] font-bold text-accent" data-testid="detail-price">
              {edition ? formatEth(edition.price) : '—'}
            </p>
            <p className="flex items-center gap-1 text-[12px] text-muted">
              <span className="flex text-accent" aria-hidden>
                {Array.from({ length: 5 }, (_, i) => (
                  <StarIcon key={i} className="size-3 fill-current" />
                ))}
              </span>
              <span>
                <span className="sr-only">Nota {nft.rating} de 5, </span>
                {nft.reviewsCount} avaliações de colecionadores
              </span>
            </p>
          </div>
          <p role="status" aria-live="polite" className="text-[12px] text-warning">
            {priceNotice}
          </p>
          <div>
            <h2 className="mb-1 text-[12px] font-bold">Sobre este NFT:</h2>
            <p className="text-[12px] text-muted">{nft.description}</p>
          </div>

          <fieldset>
            <legend className="mb-2 text-[12px] font-bold">Edição:</legend>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Edição">
              {nft.editions.map((e) => {
                const soldOut = e.available === 0
                const selected = e.id === edition?.id
                return (
                  <button
                    key={e.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    disabled={soldOut}
                    onClick={() => setEditionId(e.id)}
                    className={cn(
                      'rounded-full border px-3 py-1 text-[12px] font-semibold uppercase',
                      selected ? 'border-primary bg-primary/15 text-accent' : 'border-border text-foreground/85 hover:border-border-strong',
                      soldOut && 'cursor-not-allowed line-through opacity-50',
                    )}
                    aria-label={`Edição ${EDITION_LABELS[e.kind]}, ${formatEth(e.price)}, ${soldOut ? 'indisponível' : `${e.available} disponíveis`}`}
                  >
                    {EDITION_LABELS[e.kind]}
                  </button>
                )
              })}
            </div>
            {edition && (
              <p className="mt-2 text-[11px] text-muted">
                {edition.available === 0
                  ? 'Edição indisponível.'
                  : `${edition.available} disponível(is) · limite de ${nft.maxPerOrder} por pedido${inCart ? ` · ${inCart} já no carrinho` : ''}`}
              </p>
            )}
          </fieldset>

          <div className="hidden flex-wrap items-center justify-between gap-3 md:flex">
            <QuantityStepper value={qty} max={Math.max(1, maxQty)} onChange={setQty} disabled={unavailable || limitReached} label="Quantidade" />
            <div className="flex gap-2">
              <Button variant="secondary" size="icon" onClick={() => addToCart(false)} disabled={unavailable || limitReached || add.isPending} aria-label="Adicionar ao carrinho">
                <ShoppingCartIcon />
              </Button>
              <Button onClick={() => addToCart(true)} disabled={unavailable || limitReached || add.isPending} className="min-w-28">
                {unavailable ? 'ESGOTADO' : 'COMPRAR'}
              </Button>
              <Button variant="outline" onClick={() => toggleFavorite(nft)} aria-pressed={favorite}>
                <HeartIcon className={cn(favorite && 'fill-current')} /> {favorite ? 'Favoritado' : 'Favoritar'}
              </Button>
            </div>
          </div>
          {limitReached && <p className="text-[12px] text-warning">Você já atingiu o limite desta edição no carrinho.</p>}

          <dl className="grid gap-1 text-[12px] text-muted">
            <div className="flex gap-1">
              <dt>ID do token:</dt>
              <dd>#{nft.tokenId}</dd>
            </div>
            <div className="flex gap-1">
              <dt>Coleção:</dt>
              <dd>
                <Link to="/" search={{ collections: [nft.collection] }} hash="catalogo" className="hover:text-accent">
                  {COLLECTION_LABELS[nft.collection]}
                </Link>
              </dd>
            </div>
            <div className="flex gap-1">
              <dt>Rede:</dt>
              <dd>{NETWORK_LABELS[nft.network]}</dd>
            </div>
            <div className="flex gap-1">
              <dt>Atributos:</dt>
              <dd>{nft.attributes.join(', ')}</dd>
            </div>
          </dl>
          <div className="flex items-center gap-3 text-[12px] font-bold">
            Compartilhar este NFT:
            <a href={`https://www.facebook.com/sharer/sharer.php?u=${shareUrl}`} target="_blank" rel="noopener noreferrer" aria-label="Compartilhar no Facebook (abre em nova aba)" className="text-foreground/85 hover:text-accent">
              <FacebookIcon />
            </a>
            <a href={`https://x.com/intent/post?url=${shareUrl}`} target="_blank" rel="noopener noreferrer" aria-label="Compartilhar no X (abre em nova aba)" className="text-foreground/85 hover:text-accent">
              <XBrandIcon />
            </a>
            <button type="button" onClick={copyLink} aria-label="Copiar link" className="text-foreground/85 hover:text-accent">
              <Link2Icon className="size-3.5" />
            </button>
          </div>
        </div>
      </div>

      <Tabs defaultValue="details" className="mt-10">
        <TabsList>
          <TabsTrigger value="details">Detalhes do NFT</TabsTrigger>
          <TabsTrigger value="reviews">
            Avaliações<span className="max-sm:hidden"> de colecionadores</span> ({nft.reviewsCount})
          </TabsTrigger>
        </TabsList>
        <TabsContent value="details" className="flex flex-col gap-3 text-[12px] text-foreground/85">
          {nft.story.split('\n\n').map((p) => (
            <p key={p.slice(0, 20)}>{p}</p>
          ))}
          <dl className="flex flex-col gap-2">
            <div>
              <dt className="font-bold text-foreground">Rede:</dt>
              <dd>Cunhado na {NETWORK_LABELS[nft.network]} com procedência imutável e metadados armazenados no IPFS.</dd>
            </div>
            <div>
              <dt className="font-bold text-foreground">Contrato:</dt>
              <dd>{nft.contract} • Contrato inteligente ERC-721 verificado.</dd>
            </div>
            <div>
              <dt className="font-bold text-foreground">Direitos autorais:</dt>
              <dd>Direitos autorais do criador ({nft.creator.name}): {nft.royalties} nas vendas secundárias, pagos automaticamente pelos mercados compatíveis.</dd>
            </div>
          </dl>
        </TabsContent>
        <TabsContent value="reviews">
          <ul className="flex flex-col gap-3">
            {nft.reviews.map((r) => (
              <li key={r.id} className="rounded-md border border-border bg-surface p-3 text-[12px]">
                <p className="font-bold">
                  {r.author} <span className="font-normal text-accent">{'★'.repeat(r.rating)}</span>
                  <span className="sr-only">{r.rating} de 5 estrelas</span>
                </p>
                <p className="text-muted">{r.comment}</p>
              </li>
            ))}
          </ul>
        </TabsContent>
      </Tabs>

      <MoreFromCollection nft={nft} />

      {/* Barra fixa de compra (mobile) */}
      <div className="fixed inset-x-0 bottom-[57px] z-30 border-t border-border bg-surface/95 px-4 py-3 backdrop-blur md:hidden">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-[12px]">
            Qtd.
            <QuantityStepper value={qty} max={Math.max(1, maxQty)} onChange={setQty} disabled={unavailable || limitReached} label="Quantidade" size="sm" />
          </div>
          <span className="font-bold text-accent">{edition ? formatEth(edition.price) : ''}</span>
        </div>
        <div className="mt-2 flex gap-2">
          <Button className="flex-1 rounded-full" onClick={() => addToCart(true)} disabled={unavailable || limitReached || add.isPending}>
            {unavailable ? 'Esgotado' : 'Comprar NFT'}
          </Button>
          <Button variant="secondary" size="icon" className="rounded-full" onClick={() => addToCart(false)} disabled={unavailable || limitReached || add.isPending} aria-label="Adicionar ao carrinho">
            <ShoppingCartIcon />
          </Button>
        </div>
      </div>
      <div className="h-28 md:hidden" aria-hidden />

      <Dialog open={zoom} onOpenChange={setZoom}>
        <DialogContent className="max-w-3xl p-3">
          <DialogTitle className="sr-only">{nft.name} ampliado</DialogTitle>
          <img src={nftSrc(nft.image, 960)} alt={`Arte do NFT ${nft.name} em alta resolução`} width={960} height={960} className="w-full rounded-md" />
        </DialogContent>
      </Dialog>
    </>
  )
}

function MoreFromCollection({ nft }: { nft: NftDetail }) {
  const related = useCatalog({ collections: [nft.collection], pageSize: 6, sort: 'popular', tab: 'all', page: 1 })
  const { favIds, toggleFavorite, quickAdd } = useNftActions()
  const items = (related.data?.items ?? []).filter((n) => n.id !== nft.id).slice(0, 5)
  return (
    <section aria-labelledby="more-title" className="mt-12">
      <h2 id="more-title" className="mb-4 text-[14px] font-bold text-accent">
        Mais desta coleção
      </h2>
      {related.isPending ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          {Array.from({ length: 5 }, (_, i) => (
            <NftCardSkeleton key={i} />
          ))}
        </div>
      ) : items.length === 0 ? (
        <p className="text-[12px] text-muted">Não há outras obras nesta coleção no momento.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-5">
          {items.map((n) => (
            <li key={n.id}>
              <NftCard nft={n} favorite={favIds.has(n.id)} onToggleFavorite={toggleFavorite} onQuickAdd={quickAdd} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
