import type { CatalogSort, CatalogTab, CollectionSlug, EditionKind, NetworkId, OrderStatus, WalletType } from '@/api/contracts'

export const COLLECTION_LABELS: Record<CollectionSlug, string> = {
  'arte-digital': 'Arte digital',
  fotografia: 'Fotografia',
  musica: 'Música',
  'arte-3d': 'Arte 3D',
  colecionaveis: 'Colecionáveis',
  generativa: 'Generativa',
  jogos: 'Jogos',
  assinaturas: 'Assinaturas',
  utilidade: 'Utilidade',
}

export const COLLECTION_ORDER = Object.keys(COLLECTION_LABELS) as CollectionSlug[]

export const NETWORK_LABELS: Record<NetworkId, string> = {
  ethereum: 'Ethereum',
  polygon: 'Polygon',
  solana: 'Solana',
}

export const NETWORK_ORDER = Object.keys(NETWORK_LABELS) as NetworkId[]

export const WALLET_TYPE_LABELS: Record<WalletType, string> = {
  walletconnect: 'WalletConnect',
  metamask: 'MetaMask',
  coinbase: 'Coinbase Wallet',
}

export const SORT_LABELS: Record<CatalogSort, string> = {
  recent: 'Listados recentemente',
  'price-asc': 'Menor preço',
  'price-desc': 'Maior preço',
  popular: 'Mais populares',
}

export const TAB_LABELS: Record<CatalogTab, string> = {
  all: 'Todos os NFTs',
  new: 'Novos lançamentos',
  trending: 'Em alta',
}

export const EDITION_LABELS: Record<EditionKind, string> = {
  '1/1': '1/1',
  '1/10': '1/10',
  '1/50': '1/50',
  aberta: 'Aberta',
}

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending: 'Pendente',
  confirmed: 'Confirmado',
  rejected: 'Recusado',
}
