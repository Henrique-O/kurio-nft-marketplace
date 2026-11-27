import { useQueries } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { HeartIcon } from 'lucide-react'
import { useEffect } from 'react'
import { api } from '@/api/endpoints'
import { keys, useFavorites } from '@/api/queries'
import { NftCard, NftCardSkeleton } from '@/components/nft-card'
import { EmptyState, ErrorState } from '@/components/states'
import { Button } from '@/components/ui/button'
import { useNftActions } from '@/features/catalog/use-nft-actions'

export function FavoritesPage() {
  const favorites = useFavorites()
  const { favIds, toggleFavorite, quickAdd } = useNftActions()
  const ids = favorites.data?.nftIds ?? []
  const details = useQueries({ queries: ids.map((id) => ({ queryKey: keys.nft(id), queryFn: () => api.nfts.detail(id) })) })
  useEffect(() => {
    document.title = 'Lista de interesse — Kurio'
  }, [])
  return (
    <section aria-labelledby="fav-title">
      <h1 id="fav-title" className="mb-4 text-[14px] font-bold">
        Lista de interesse
      </h1>
      {favorites.isError ? (
        <ErrorState error={favorites.error} onRetry={() => favorites.refetch()} />
      ) : favorites.isPending ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <NftCardSkeleton key={i} />
          ))}
        </div>
      ) : ids.length === 0 ? (
        <EmptyState
          icon={<HeartIcon className="size-7 text-subtle" aria-hidden />}
          title="Nenhum favorito ainda"
          description="Toque no coração de um NFT para salvá-lo aqui."
          action={
            <Button asChild>
              <Link to="/" hash="catalogo">
                Explorar NFTs
              </Link>
            </Button>
          }
        />
      ) : (
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-3">
          {details.map((d, i) => (
            <li key={ids[i]}>{d.data ? <NftCard nft={d.data} favorite={favIds.has(ids[i])} onToggleFavorite={toggleFavorite} onQuickAdd={quickAdd} /> : <NftCardSkeleton />}</li>
          ))}
        </ul>
      )}
    </section>
  )
}
