import { getRouteApi, Link } from '@tanstack/react-router'
import { ArrowRightIcon, SearchIcon, SlidersHorizontalIcon } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { useFeatured } from '@/api/queries'
import { NftImage } from '@/components/nft-image'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { CatalogSection, useCatalogNavigation } from '@/features/catalog/catalog-section'
import { outOfScope } from '@/lib/out-of-scope'
import { cn } from '@/lib/utils'
import type { CatalogSearch } from '@/router'

const route = getRouteApi('/')

export function HomePage() {
  const search = route.useSearch()
  useEffect(() => {
    document.title = 'Kurio — Marketplace de NFTs'
  }, [])
  return <HomeContent search={search} />
}

/** Conteúdo da home; também usado como fundo dos diálogos de login/cadastro. */
export function HomeContent({ search }: { search: CatalogSearch }) {
  return (
    <>
      <MobileSearch search={search} />
      <Hero />
      <CatalogSection search={search} />
      <Promos />
      <Journal />
    </>
  )
}

function MobileSearch({ search }: { search: CatalogSearch }) {
  const update = useCatalogNavigation(search)
  const [value, setValue] = useState(search.q ?? '')
  useEffect(() => setValue(search.q ?? ''), [search.q])
  // Busca com debounce; a URL é atualizada com replace para não poluir o histórico.
  useEffect(() => {
    if ((search.q ?? '') === value.trim()) return
    const t = setTimeout(() => update({ q: value.trim() || undefined }, { replace: true }), 400)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])
  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    update({ q: value.trim() || undefined })
    document.getElementById('catalogo')?.scrollIntoView()
  }
  return (
    <form role="search" onSubmit={onSubmit} className="container-page pt-4 md:hidden">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <label htmlFor="mobile-search" className="sr-only">
            Explorar coleções
          </label>
          <input
            id="mobile-search"
            type="search"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="Explorar coleções"
            className="h-10 w-full rounded-full border border-border bg-surface pl-9 pr-3 text-[13px] placeholder:text-subtle focus-visible:border-primary focus-visible:outline-none"
          />
        </div>
        <a href="#catalogo" className="flex size-10 items-center justify-center rounded-md bg-primary text-primary-foreground" aria-label="Ir para filtros do catálogo">
          <SlidersHorizontalIcon className="size-4" />
        </a>
      </div>
    </form>
  )
}

function Hero() {
  const featured = useFeatured()
  const [index, setIndex] = useState(0)
  const slides = featured.data?.hero ?? []
  const current = slides[index]

  return (
    <section aria-labelledby="hero-title" className="container-page pt-4 md:pt-10">
      <div className="relative grid items-center gap-6 overflow-hidden rounded-xl bg-[#3a2716] p-4 md:grid-cols-[1.1fr_1fr] md:gap-10 md:rounded-none md:bg-transparent md:p-0">
        <div className="relative z-10 flex max-w-[58%] flex-col gap-3 md:max-w-none md:gap-4">
          <p className="text-[11px] font-semibold md:text-[12px]">Bem-vindo à Kurio</p>
          <h1 id="hero-title" className="max-w-[16ch] text-[19px] font-bold uppercase leading-tight tracking-wide md:max-w-none md:text-[34px] md:leading-[1.5] lg:text-[42px]">
            Seja dono do futuro <br className="hidden md:block" />
            da arte digital
          </h1>
          <p className="max-w-md text-[10px] leading-relaxed text-foreground/85 md:text-[13px]">
            Descubra NFTs selecionados de criadores emergentes e consagrados. Colecione arte digital rara, apoie artistas e tenha uma parte da cultura da internet.
          </p>
          <div>
            <Button asChild size="sm" className="md:h-10 md:px-6">
              <a href="#catalogo">
                EXPLORAR <ArrowRightIcon className="md:hidden" />
              </a>
            </Button>
          </div>
        </div>
        <div className="absolute -right-6 bottom-0 top-0 w-[46%] md:static md:w-auto">
          {current ? (
            <Link to="/nft/$nftId" params={{ nftId: current.id }} className="block h-full md:h-auto" aria-label={`Ver ${current.name}`}>
              <NftImage
                image={current.image}
                alt={`Arte do NFT ${current.name}`}
                priority
                sizes="(min-width: 768px) 460px, 45vw"
                className="h-full rounded-lg md:aspect-[1/1] md:h-auto md:max-h-[460px] md:rounded-xl"
              />
            </Link>
          ) : featured.isError ? (
            <div className="flex h-full items-center justify-center rounded-lg bg-surface-2 p-3 text-center text-[11px] text-muted md:aspect-[1/1] md:max-h-[460px] md:rounded-xl">
              Destaques indisponíveis no momento.
            </div>
          ) : (
            <Skeleton className="h-full rounded-lg md:aspect-[1/1] md:h-auto md:max-h-[460px] md:rounded-xl" />
          )}
        </div>
      </div>
      <div className="mt-3 flex justify-center gap-1 md:mt-[-36px] md:w-[52%]" role="group" aria-label="Destaques">
        {slides.length === 0 &&
          [0, 1, 2].map((i) => (
            <span key={i} className="flex size-6 items-center justify-center" aria-hidden>
              <span className="size-2 rounded-full bg-primary/20" />
            </span>
          ))}
        {slides.map((s, i) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setIndex(i)}
            aria-label={`Mostrar ${s.name}`}
            aria-pressed={i === index}
            className="group flex size-6 items-center justify-center rounded-full"
          >
            <span className={cn('size-2 rounded-full transition-colors', i === index ? 'bg-primary' : 'bg-primary/40 group-hover:bg-primary/70')} />
          </button>
        ))}
      </div>
    </section>
  )
}

function Promos() {
  const featured = useFeatured()
  const hero = featured.data?.hero
  const promos = [
    {
      title: 'Lançamentos gênesis de edição limitada',
      text: 'Colecione edições escassas diretamente dos criadores na abertura da revelação pública.',
      nft: hero?.[0],
      search: { tab: 'new' } as CatalogSearch,
    },
    {
      title: 'Arte digital selecionada e muito mais',
      text: 'Explore novos artistas, coleções verificadas e obras digitais que definem a cultura.',
      nft: hero?.[2],
      search: { collections: ['arte-digital'] } as CatalogSearch,
    },
  ]
  return (
    <section aria-label="Coleções em destaque" className="container-page grid gap-4 py-6 md:grid-cols-2">
      {promos.map((p) => (
        <article key={p.title} className="grid grid-cols-[42%_1fr] overflow-hidden rounded-lg border border-border bg-surface">
          {p.nft ? <NftImage image={p.nft.image} alt="" className="rounded-none" sizes="240px" /> : <Skeleton className="aspect-square rounded-none" />}
          <div className="flex flex-col items-end justify-center gap-3 p-4 text-right">
            <h2 className="text-[13px] font-bold">{p.title}</h2>
            <p className="text-[11px] text-muted">{p.text}</p>
            <Button asChild size="sm">
              <Link to="/" search={p.search} hash="catalogo">
                Explorar <ArrowRightIcon />
              </Link>
            </Button>
          </div>
        </article>
      ))}
    </section>
  )
}

const POSTS = [
  { date: '12 de setembro', read: '6 min', title: 'Como funciona a propriedade de NFTs', text: 'Aprenda a colecionar, negociar e verificar ativos digitais.', image: 'neon-vessel' as const },
  { date: '13 de setembro', read: '2 min', title: '10 artistas digitais para acompanhar', text: 'Conheça criadores que moldam a cultura digital.', image: 'emerald-ape' as const },
  { date: '15 de setembro', read: '3 min', title: 'Raridade, atributos e procedência', text: 'Entenda raridade, procedência, direitos autorais e utilidade.', image: 'sage-nomad' as const },
  { date: '15 de setembro', read: '2 min', title: 'Como proteger sua carteira', text: 'Proteja sua carteira, seus ativos e sua identidade.', image: 'golden-signal' as const },
]

function Journal() {
  return (
    <section aria-labelledby="journal-title" className="container-page py-10">
      <h2 id="journal-title" className="text-center text-[18px] font-bold md:text-[22px]">
        Diário da Cunhagem
      </h2>
      <p className="mb-6 mt-1 text-center text-[12px] text-muted">Histórias, guias e insights para colecionadores sobre o universo da propriedade digital.</p>
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
        {POSTS.map((p) => (
          <li key={p.title} className="flex flex-col overflow-hidden rounded-lg border border-border bg-surface">
            <NftImage image={p.image} alt="" className="rounded-none" sizes="(min-width: 768px) 280px, 45vw" />
            <div className="flex flex-1 flex-col gap-1.5 p-3">
              <p className="text-[10px] text-muted">
                {p.date} | Leitura de {p.read}
              </p>
              <h3 className="text-[12px] font-bold">{p.title}</h3>
              <p className="text-[11px] text-muted">{p.text}</p>
              <button type="button" onClick={() => outOfScope('O conteúdo editorial')} className="mt-auto w-fit text-[11px] text-accent hover:underline">
                Ler mais <span className="sr-only">sobre {p.title}</span> →
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
