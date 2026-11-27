import { useQueryClient } from '@tanstack/react-query'
import { useNavigate, useRouterState } from '@tanstack/react-router'
import { toast } from 'sonner'
import type { NftSummary } from '@/api/contracts'
import { api } from '@/api/endpoints'
import { errorMessage, keys, useAddToCart, useFavorites, useToggleFavorite } from '@/api/queries'
import { useSession } from '@/lib/session'
import { defaultEditionOf } from './editions'

/** Ações compartilhadas dos cards (favoritar e adicionar rápido ao carrinho). */
export function useNftActions() {
  const session = useSession()
  const navigate = useNavigate()
  const href = useRouterState({ select: (s) => s.location.href })
  const qc = useQueryClient()
  const favorites = useFavorites()
  const toggle = useToggleFavorite()
  const add = useAddToCart()
  const favIds = new Set(favorites.data?.nftIds ?? [])

  const toggleFavorite = (nft: NftSummary) => {
    if (!session) {
      toast.message('Entre para salvar favoritos')
      void navigate({ to: '/entrar', search: { redirect: href } })
      return
    }
    toggle.mutate({ nftId: nft.id, favorite: !favIds.has(nft.id) })
  }

  const quickAdd = async (nft: NftSummary) => {
    try {
      const detail = await qc.fetchQuery({ queryKey: keys.nft(nft.id), queryFn: () => api.nfts.detail(nft.id) })
      const edition = defaultEditionOf(detail.editions)
      if (!edition || edition.available === 0) {
        toast.error(`${nft.name} está esgotado`)
        return
      }
      await add.mutateAsync({ nftId: nft.id, editionId: edition.id, quantity: 1, name: nft.name })
      toast.success(`${nft.name} adicionado ao carrinho`, {
        description: `Edição ${edition.kind}`,
        action: { label: 'Ver carrinho', onClick: () => navigate({ to: '/carrinho' }) },
      })
    } catch (e) {
      toast.error('Não foi possível adicionar ao carrinho', { description: errorMessage(e) })
    }
  }

  return { favIds, toggleFavorite, quickAdd }
}
