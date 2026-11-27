import { useEffect, useState } from 'react'
import type { CatalogResponse, CollectionSlug, NetworkId } from '@/api/contracts'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Slider } from '@/components/ui/slider'
import { COLLECTION_LABELS, COLLECTION_ORDER, NETWORK_LABELS, NETWORK_ORDER } from '@/lib/labels'
import { formatEth } from '@/lib/money'
import type { CatalogSearch } from '@/router'

const PRICE_MAX = 13

export function CatalogFilters({
  search,
  facets,
  onChange,
  idPrefix = 'f',
}: {
  search: CatalogSearch
  facets: CatalogResponse['facets'] | undefined
  onChange: (patch: Partial<CatalogSearch>) => void
  idPrefix?: string
}) {
  const [range, setRange] = useState<[number, number]>([Number(search.minPrice ?? 0), Number(search.maxPrice ?? PRICE_MAX)])
  useEffect(() => {
    setRange([Number(search.minPrice ?? 0), Number(search.maxPrice ?? PRICE_MAX)])
  }, [search.minPrice, search.maxPrice])

  const toggle = <T extends string>(list: T[] | undefined, value: T): T[] | undefined => {
    const set = new Set(list ?? [])
    if (set.has(value)) set.delete(value)
    else set.add(value)
    return set.size ? [...set] : undefined
  }

  const count = <T extends string>(arr: { value: T; count: number }[] | undefined, v: T) => arr?.find((x) => x.value === v)?.count

  return (
    <div className="flex flex-col gap-6">
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-2 text-[13px] font-bold">Coleções</legend>
        {COLLECTION_ORDER.map((slug: CollectionSlug) => {
          const id = `${idPrefix}-col-${slug}`
          const checked = search.collections?.includes(slug) ?? false
          const c = count(facets?.collections, slug)
          return (
            <div key={slug} className="flex items-center gap-2 rounded-sm px-1 py-1 hover:bg-surface-2">
              <Checkbox id={id} checked={checked} onCheckedChange={() => onChange({ collections: toggle(search.collections, slug) })} />
              <label htmlFor={id} className={`flex flex-1 justify-between text-[12px] ${checked ? 'text-accent' : 'text-foreground/90'}`}>
                <span>{COLLECTION_LABELS[slug]}</span>
                <span className="tabular-nums text-muted">{c === undefined ? <span className="skeleton inline-block h-3 w-5 align-middle" aria-hidden /> : `(${c})`}</span>
              </label>
            </div>
          )
        })}
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-[13px] font-bold">Faixa de preço</legend>
        <Slider
          min={0}
          max={PRICE_MAX}
          step={0.1}
          value={range}
          onValueChange={(v) => setRange([v[0], v[1]] as [number, number])}
          thumbLabels={['Preço mínimo', 'Preço máximo']}
        />
        <p className="text-[12px] text-muted" aria-live="polite">
          Preço: {range[0].toFixed(2)} – {range[1].toFixed(2)} ETH
        </p>
        <div className="flex gap-2">
          <Button
            size="sm"
            onClick={() =>
              onChange({
                minPrice: range[0] > 0 ? range[0].toFixed(2) : undefined,
                maxPrice: range[1] < PRICE_MAX ? range[1].toFixed(2) : undefined,
              })
            }
          >
            Aplicar
          </Button>
          {(search.minPrice || search.maxPrice) && (
            <Button size="sm" variant="ghost" onClick={() => onChange({ minPrice: undefined, maxPrice: undefined })}>
              Limpar
            </Button>
          )}
        </div>
        {facets && (
          <p className="text-[11px] text-subtle">
            Catálogo de {formatEth(facets.priceRange.min)} a {formatEth(facets.priceRange.max)}
          </p>
        )}
      </fieldset>

      <fieldset className="flex flex-col gap-1">
        <legend className="mb-2 text-[13px] font-bold">Rede</legend>
        {NETWORK_ORDER.map((n: NetworkId) => {
          const id = `${idPrefix}-net-${n}`
          const checked = search.networks?.includes(n) ?? false
          const c = count(facets?.networks, n)
          return (
            <div key={n} className="flex items-center gap-2 rounded-sm px-1 py-1 hover:bg-surface-2">
              <Checkbox id={id} checked={checked} onCheckedChange={() => onChange({ networks: toggle(search.networks, n) })} />
              <label htmlFor={id} className={`flex flex-1 justify-between text-[12px] ${checked ? 'text-accent' : 'text-foreground/90'}`}>
                <span>{NETWORK_LABELS[n]}</span>
                <span className="tabular-nums text-muted">{c === undefined ? '' : `(${c})`}</span>
              </label>
            </div>
          )
        })}
      </fieldset>
    </div>
  )
}
