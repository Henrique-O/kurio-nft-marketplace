import { Link, useNavigate } from '@tanstack/react-router'
import { ChevronLeftIcon, ChevronRightIcon, SlidersHorizontalIcon, XIcon } from 'lucide-react'
import { useEffect, useRef } from 'react'
import type { CatalogSort, CatalogTab } from '@/api/contracts'
import { useCatalog, useFeatured } from '@/api/queries'
import { NftCard, NftCardSkeleton } from '@/components/nft-card'
import { NftImage } from '@/components/nft-image'
import { Price } from '@/components/price'
import { EmptyState, ErrorState } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { COLLECTION_LABELS, NETWORK_LABELS, SORT_LABELS, TAB_LABELS } from '@/lib/labels'
import { cn } from '@/lib/utils'
import type { CatalogSearch } from '@/router'
import { CatalogFilters } from './filters'
import { useNftActions } from './use-nft-actions'

export const PAGE_SIZE = 9

export function useCatalogNavigation(search: CatalogSearch) {
  const navigate = useNavigate()
  /** Toda mudança de filtro reinicia a paginação; a URL é a fonte da verdade. */
  return (patch: Partial<CatalogSearch>, opts: { resetPage?: boolean; replace?: boolean } = {}) => {
    const resetPage = opts.resetPage ?? !('page' in patch)
    void navigate({
      to: '/',
      search: { ...search, ...patch, ...(resetPage ? { page: undefined } : {}) },
      replace: opts.replace,
      resetScroll: false,
    })
  }
}

export function CatalogSection({ search }: { search: CatalogSearch }) {
  const query = {
    q: search.q,
    collections: search.collections,
    networks: search.networks,
    minPrice: search.minPrice,
    maxPrice: search.maxPrice,
    sort: search.sort ?? 'recent',
    tab: search.tab ?? 'all',
    page: search.page ?? 1,
    pageSize: PAGE_SIZE,
  }
  const catalog = useCatalog(query)
  const featured = useFeatured()
  const update = useCatalogNavigation(search)
  const { favIds, toggleFavorite, quickAdd } = useNftActions()
  const headingRef = useRef<HTMLHeadingElement>(null)
  const data = catalog.data
  const showSkeleton = catalog.isPending
  const tab = search.tab ?? 'all'

  // Página fora do intervalo (ex.: após filtrar) volta para a última válida.
  useEffect(() => {
    if (data && query.page > data.totalPages) update({ page: data.totalPages > 1 ? data.totalPages : undefined }, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.totalPages, query.page])

  const activeChips = [
    search.q ? { key: 'q', label: `Busca: “${search.q}”`, clear: { q: undefined } } : null,
    ...(search.collections ?? []).map((c) => ({
      key: `c-${c}`,
      label: COLLECTION_LABELS[c],
      clear: { collections: search.collections!.filter((x) => x !== c).length ? search.collections!.filter((x) => x !== c) : undefined },
    })),
    ...(search.networks ?? []).map((n) => ({
      key: `n-${n}`,
      label: NETWORK_LABELS[n],
      clear: { networks: search.networks!.filter((x) => x !== n).length ? search.networks!.filter((x) => x !== n) : undefined },
    })),
    search.minPrice || search.maxPrice
      ? { key: 'price', label: `${search.minPrice ?? '0'}–${search.maxPrice ?? '∞'} ETH`, clear: { minPrice: undefined, maxPrice: undefined } }
      : null,
  ].filter(Boolean) as { key: string; label: string; clear: Partial<CatalogSearch> }[]

  const goToPage = (page: number) => {
    update({ page: page > 1 ? page : undefined }, { resetPage: false })
    headingRef.current?.scrollIntoView({ block: 'start' })
    headingRef.current?.focus({ preventScroll: true })
  }

  const spotlight = featured.data?.spotlight

  return (
    <section id="catalogo" aria-labelledby="catalog-title" className="container-page scroll-mt-20 py-8">
      <h2 id="catalog-title" ref={headingRef} tabIndex={-1} className="sr-only">
        Catálogo de NFTs
      </h2>
      <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
        {/* Filtros (desktop) */}
        <aside className="hidden flex-col gap-6 lg:flex" aria-label="Filtros do catálogo">
          <div className="rounded-lg border border-border bg-surface p-4">
            <CatalogFilters search={search} facets={data?.facets} onChange={(p) => update(p)} idPrefix="desk" />
          </div>
          <div className="rounded-lg border border-border bg-surface p-4">
            <p className="text-[13px] font-bold text-accent">NFT EM DESTAQUE</p>
            <p className="mb-3 text-center text-[12px] font-bold">OFERTA LIMITADA</p>
            {spotlight ? (
              <Link to="/nft/$nftId" params={{ nftId: spotlight.id }} className="group flex flex-col gap-2">
                <NftImage image={spotlight.image} alt={`Arte do NFT em destaque ${spotlight.name}`} sizes="208px" />
                <span className="text-[12px] font-medium group-hover:text-accent">{spotlight.name}</span>
                <Price value={spotlight.price} className="text-[12px]" />
              </Link>
            ) : (
              <Skeleton className="aspect-square w-full" />
            )}
          </div>
        </aside>

        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border">
            <div role="group" aria-label="Seleção do catálogo" className="-mb-px flex gap-5 overflow-x-auto">
              {(Object.keys(TAB_LABELS) as CatalogTab[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={tab === t}
                  onClick={() => update({ tab: t === 'all' ? undefined : t })}
                  className={cn(
                    'whitespace-nowrap border-b-2 pb-2 text-[13px] font-semibold',
                    tab === t ? 'border-primary text-accent' : 'border-transparent text-foreground/85 hover:text-foreground',
                  )}
                >
                  {TAB_LABELS[t]}
                </button>
              ))}
            </div>
            <div className="mb-2 flex items-center gap-2">
              <Sheet>
                <SheetTrigger asChild>
                  <Button variant="secondary" size="sm" className="lg:hidden">
                    <SlidersHorizontalIcon /> Filtros{activeChips.length ? ` (${activeChips.length})` : ''}
                  </Button>
                </SheetTrigger>
                <SheetContent side="left" aria-describedby="filters-desc">
                  <SheetTitle>Filtros</SheetTitle>
                  <SheetDescription id="filters-desc">Os resultados são atualizados a cada alteração.</SheetDescription>
                  <CatalogFilters search={search} facets={data?.facets} onChange={(p) => update(p)} idPrefix="mob" />
                </SheetContent>
              </Sheet>
              <label htmlFor="catalog-sort" className="hidden text-[12px] text-foreground/85 sm:inline">
                Ordenar por:
              </label>
              <Select value={search.sort ?? 'recent'} onValueChange={(v) => update({ sort: v === 'recent' ? undefined : (v as CatalogSort) })}>
                <SelectTrigger id="catalog-sort" aria-label="Ordenar por" className="h-8 w-auto min-w-44 border-none bg-transparent px-1 text-[12px] font-semibold">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent align="end">
                  {(Object.keys(SORT_LABELS) as CatalogSort[]).map((s) => (
                    <SelectItem key={s} value={s}>
                      {SORT_LABELS[s]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {activeChips.length > 0 && (
            <ul className="flex flex-wrap items-center gap-2" aria-label="Filtros ativos">
              {activeChips.map((chip) => (
                <li key={chip.key}>
                  <button
                    type="button"
                    onClick={() => update(chip.clear)}
                    className="inline-flex items-center gap-1 rounded-full border border-primary/50 px-2.5 py-1 text-[11px] text-accent hover:bg-primary/10"
                    aria-label={`Remover filtro ${chip.label}`}
                  >
                    {chip.label} <XIcon className="size-3" aria-hidden />
                  </button>
                </li>
              ))}
              <li>
                <button
                  type="button"
                  className="text-[11px] text-muted underline-offset-2 hover:underline"
                  onClick={() => update({ q: undefined, collections: undefined, networks: undefined, minPrice: undefined, maxPrice: undefined })}
                >
                  Limpar filtros
                </button>
              </li>
            </ul>
          )}

          <p className="sr-only" role="status" aria-live="polite">
            {catalog.isFetching ? 'Carregando resultados…' : data ? `${data.total} NFTs encontrados. Página ${data.page} de ${data.totalPages}.` : ''}
          </p>

          {catalog.isError && !data ? (
            <ErrorState error={catalog.error} onRetry={() => catalog.refetch()} retrying={catalog.isFetching} title="Não foi possível carregar o catálogo" />
          ) : showSkeleton ? (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4" data-testid="catalog-skeleton" aria-busy="true">
              {Array.from({ length: PAGE_SIZE }, (_, i) => (
                <NftCardSkeleton key={i} />
              ))}
            </div>
          ) : data && data.items.length === 0 ? (
            <EmptyState
              title="Nenhum NFT encontrado"
              description="Ajuste a busca ou os filtros para ver mais resultados."
              action={
                activeChips.length > 0 ? (
                  <Button variant="outline" size="sm" onClick={() => update({ q: undefined, collections: undefined, networks: undefined, minPrice: undefined, maxPrice: undefined })}>
                    Limpar filtros
                  </Button>
                ) : undefined
              }
            />
          ) : data ? (
            <>
              {catalog.isError && (
                <p role="alert" className="text-[12px] text-danger">
                  Falha ao atualizar os resultados. Exibindo a última versão carregada.{' '}
                  <button className="underline" onClick={() => catalog.refetch()}>
                    Tentar novamente
                  </button>
                </p>
              )}
              <ul
                className={cn('grid grid-cols-2 gap-3 transition-opacity md:grid-cols-3 md:gap-4', catalog.isPlaceholderData && 'opacity-60')}
                aria-busy={catalog.isFetching}
                data-testid="catalog-grid"
              >
                {data.items.map((nft, i) => (
                  <li key={nft.id}>
                    <NftCard nft={nft} priority={i < 3} favorite={favIds.has(nft.id)} onToggleFavorite={toggleFavorite} onQuickAdd={quickAdd} />
                  </li>
                ))}
              </ul>
              {data.totalPages > 1 && (
                <nav aria-label="Paginação" className="flex items-center justify-end gap-1.5 pt-2">
                  <Button variant="ghost" size="icon-sm" disabled={data.page <= 1} onClick={() => goToPage(data.page - 1)} aria-label="Página anterior">
                    <ChevronLeftIcon />
                  </Button>
                  {Array.from({ length: data.totalPages }, (_, i) => i + 1).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => goToPage(p)}
                      aria-current={p === data.page ? 'page' : undefined}
                      aria-label={`Página ${p}`}
                      className={cn(
                        'flex size-7 items-center justify-center rounded-sm text-[12px] font-semibold',
                        p === data.page ? 'bg-primary text-primary-foreground' : 'bg-surface-2 text-foreground hover:bg-surface-3',
                      )}
                    >
                      {p}
                    </button>
                  ))}
                  <Button variant="ghost" size="icon-sm" disabled={data.page >= data.totalPages} onClick={() => goToPage(data.page + 1)} aria-label="Próxima página">
                    <ChevronRightIcon />
                  </Button>
                </nav>
              )}
            </>
          ) : null}
        </div>
      </div>
    </section>
  )
}
