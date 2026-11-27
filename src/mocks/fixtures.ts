import type {
  CollectionSlug,
  Edition,
  EditionKind,
  ImageKey,
  NetworkId,
  NftDetail,
  Review,
  Wallet,
} from '@/api/contracts'
import Big from 'big.js'

/** Data de referência fixa para manter fixtures e testes determinísticos. */
export const REFERENCE_DATE = new Date('2026-11-20T12:00:00.000Z')

const NAMES: Record<ImageKey, string[]> = {
  'emerald-ape': ['Emerald Ape', 'Jade Rebel', 'Forest Ace', 'Varsity Moss', 'Verdant King', 'Clover Chief'],
  'sage-nomad': ['Sage Nomad', 'Cosmic Bloom', 'Violet Nomad', 'Lilac Drifter', 'Moss Wanderer', 'Plum Hiker'],
  'neon-vessel': ['Neon Vessel', 'Ivory Baron', 'Onyx Muse', 'Velvet Sage', 'Midnight Tailor', 'Obsidian Poet'],
  'golden-signal': ['Golden Signal', 'Golden Beat', 'Amber Echo', 'Honey Static', 'Sunset Tempo', 'Brass Rhythm'],
}

const COLLECTIONS: CollectionSlug[] = [
  'arte-digital',
  'fotografia',
  'musica',
  'arte-3d',
  'colecionaveis',
  'generativa',
  'jogos',
  'assinaturas',
  'utilidade',
]
const NETWORKS: NetworkId[] = ['ethereum', 'ethereum', 'polygon', 'ethereum', 'solana', 'polygon']
const IMAGES: ImageKey[] = ['emerald-ape', 'sage-nomad', 'neon-vessel', 'golden-signal']
const ATTRIBUTES: Record<ImageKey, string[]> = {
  'emerald-ape': ['Óculos', 'Esmeralda', 'Jaqueta varsity'],
  'sage-nomad': ['Chapéu bucket', 'Moletom', 'Sereno'],
  'neon-vessel': ['Gola alta', 'Brinco dourado', 'Elegante'],
  'golden-signal': ['Fones', 'Pelagem dourada', 'Ritmo'],
}

const REVIEW_TEXTS = [
  'Arte impecável e entrega instantânea na carteira.',
  'A procedência verificada me deu muita segurança.',
  'Detalhes incríveis em alta resolução.',
  'Uma das melhores peças da minha coleção.',
  'Ótimo custo-benefício para a edição 1/50.',
]

function seeded(n: number) {
  let s = n * 9301 + 49297
  return () => {
    s = (s * 9301 + 49297) % 233280
    return s / 233280
  }
}

function money(value: number) {
  return new Big(value).round(2, Big.roundHalfEven).toString()
}

function buildEditions(id: string, base: number, rnd: () => number, soldOut: boolean): Edition[] {
  const kinds: { kind: EditionKind; supply: number | null; factor: number }[] = [
    { kind: '1/1', supply: 1, factor: 3.2 },
    { kind: '1/10', supply: 10, factor: 1.6 },
    { kind: '1/50', supply: 50, factor: 1 },
    { kind: 'aberta', supply: null, factor: 0.7 },
  ]
  return kinds.map(({ kind, supply, factor }) => {
    const sold = supply === null ? Math.floor(rnd() * 40) : Math.floor(rnd() * (supply - 1))
    const available = soldOut ? 0 : supply === null ? 999 - sold : Math.max(0, supply - sold)
    return {
      id: `${id}-${kind === 'aberta' ? 'open' : kind.replace('/', 'of')}`,
      kind,
      supply,
      available: kind === '1/1' && rnd() > 0.5 ? 0 : available,
      price: money(base * factor),
    }
  })
}

export function defaultEdition(editions: Edition[]): Edition {
  const sorted = [...editions].sort((a, b) => new Big(a.price).cmp(b.price))
  return sorted.find((e) => e.available > 0 && e.kind !== 'aberta') ?? sorted.find((e) => e.available > 0) ?? sorted[0]
}

function reviewsFor(index: number, rnd: () => number): Review[] {
  return Array.from({ length: 4 }, (_, i) => ({
    id: `rev-${index}-${i}`,
    author: ['Marina S.', 'Carlos T.', 'Joana P.', 'Rafael M.', 'Lia K.'][(index + i) % 5],
    rating: 4 + (rnd() > 0.35 ? 1 : 0),
    comment: REVIEW_TEXTS[(index + i) % REVIEW_TEXTS.length],
    createdAt: new Date(REFERENCE_DATE.getTime() - (i + 1) * 86_400_000 * 3).toISOString(),
  }))
}

/** Gera 54 NFTs determinísticos, com variedade suficiente para filtros e paginação. */
export function buildNfts(): NftDetail[] {
  const list: NftDetail[] = []
  const TOTAL = 54
  for (let i = 0; i < TOTAL; i++) {
    const rnd = seeded(i + 1)
    const image = IMAGES[i % IMAGES.length]
    const names = NAMES[image]
    const name = names[Math.floor(i / IMAGES.length) % names.length]
    const tokenNumber = ((i * 137 + 42) % 900) + 1
    const tokenId = String(tokenNumber).padStart(3, '0')
    const id = `nft-${tokenId}`
    const base = 0.3 + ((i * 7919) % 1200) / 100
    const soldOut = i === 13
    const editions = buildEditions(id, base, rnd, soldOut)
    const def = defaultEdition(editions)
    const discounted = i % 6 === 2
    list.push({
      id,
      tokenId,
      name: `${name} #${tokenId}`,
      image,
      collection: COLLECTIONS[(i * 5) % COLLECTIONS.length],
      network: NETWORKS[i % NETWORKS.length],
      price: def.price,
      originalPrice: discounted ? money(Number(def.price) * 1.15) : null,
      rarity: i % 7 === 2 ? 'raro' : null,
      available: editions.reduce((acc, e) => acc + e.available, 0),
      listedAt: new Date(REFERENCE_DATE.getTime() - i * 86_400_000 * 1.5).toISOString(),
      popularity: Math.round((Math.sin(i * 1.7) + 1) * 500 + (i % 5) * 37),
      version: 1,
      description: `Um colecionável digital finalizado à mão da coleção Kurio Editions, verificado na Ethereum, com arte desbloqueável e acesso para colecionadores.`,
      story: `${name} #${tokenId} é uma obra digital da coleção Kurio Editions. Cada atributo fica armazenado nos metadados do token e verificado on-chain. A obra explora identidade, movimento e luz em um mundo digital sem fronteiras.\n\nA propriedade inclui a arte em alta resolução, lançamentos exclusivos para colecionadores e um registro permanente de procedência registrada na rede. O criador recebe 5% de direitos autorais nas vendas secundárias, apoiando novos trabalhos e lançamentos da comunidade.`,
      creator: { name: ['Nova Sato', 'Iris Vale', 'Theo Mar', 'Luma Reis'][i % 4], handle: ['@novasato', '@irisvale', '@theomar', '@lumareis'][i % 4] },
      attributes: ATTRIBUTES[image],
      rating: 4.8,
      reviewsCount: 19,
      reviews: reviewsFor(i, rnd),
      contract: `0x7A42${String(i).padStart(2, '0')}…1968`,
      royalties: '5%',
      editions,
      maxPerOrder: 10,
    })
  }

  // Ajustes intencionais para cenários documentados.
  const emerald = list[0]
  emerald.id = 'nft-042'
  emerald.tokenId = '042'
  emerald.name = 'Emerald Ape #042'
  emerald.collection = 'arte-digital'
  emerald.network = 'ethereum'
  emerald.editions = [
    { id: 'nft-042-1of1', kind: '1/1', supply: 1, available: 0, price: '3.80' },
    { id: 'nft-042-1of10', kind: '1/10', supply: 10, available: 3, price: '1.90' },
    { id: 'nft-042-1of50', kind: '1/50', supply: 50, available: 12, price: '1.19' },
    { id: 'nft-042-open', kind: 'aberta', supply: null, available: 500, price: '0.84' },
  ]
  emerald.price = '1.19'
  emerald.originalPrice = null
  emerald.maxPerOrder = 5
  emerald.available = 515

  const sage = list[1]
  sage.id = 'nft-009'
  sage.tokenId = '009'
  sage.name = 'Sage Nomad #009'
  sage.editions = sage.editions.map((e) => ({ ...e, id: e.id.replace(/^nft-\d+/, 'nft-009') }))
  sage.price = '1.69'
  sage.editions = sage.editions.map((e) => (e.kind === '1/50' ? { ...e, price: '1.69', available: 20 } : e))

  const neon = list[2]
  neon.id = 'nft-552'
  neon.tokenId = '552'
  neon.name = 'Neon Vessel #552'
  neon.editions = neon.editions.map((e) => ({ ...e, id: e.id.replace(/^nft-\d+/, 'nft-552') }))
  neon.editions = neon.editions.map((e) => (e.kind === '1/50' ? { ...e, price: '1.99', available: 15 } : e))
  neon.price = '1.99'
  neon.originalPrice = '2.29'
  neon.rarity = 'raro'

  for (const nft of list) {
    // Textos derivados do nome final (após os ajustes acima).
    nft.story = nft.story.replace(/^[^#]+#\d+/, nft.name)
    const def = defaultEdition(nft.editions)
    nft.price = def.price
    nft.available = nft.editions.reduce((acc, e) => acc + e.available, 0)
  }
  return list
}

export interface FixtureUser {
  id: string
  username: string
  email: string
  password: string
  displayName: string
  ensName: string
  walletNickname: string
  wallets: { primary: Omit<Wallet, 'id' | 'slot'> | null; secondary: Omit<Wallet, 'id' | 'slot'> | null }
}

/** Credenciais fictícias (documentadas no README). */
export const FIXTURE_USERS: FixtureUser[] = [
  {
    id: 'usr_ana',
    username: 'ana.colecionadora',
    email: 'colecionador@kurio.test',
    password: 'Kurio@123',
    displayName: 'Ana Lima',
    ensName: 'ana',
    walletNickname: 'Principal',
    wallets: {
      primary: {
        displayName: 'Ana Lima',
        nickname: 'Principal',
        network: 'ethereum',
        profileName: 'ana.colecionadora',
        address: '0xA91F3c5e2B7d4F1a9C0e8B6d2A4f7E1c9B3dE82C',
        ensOrSecondary: '',
        type: 'metamask',
        referralCode: 'KURIO-ANA',
        email: 'colecionador@kurio.test',
        ensName: 'ana',
        connected: true,
      },
      secondary: {
        displayName: 'Ana Lima',
        nickname: 'Reserva',
        network: 'polygon',
        profileName: 'ana.colecionadora',
        address: '0x5B2e9D1c7A3f8E6b4C0d2A9F1e7B3c5D8a6F4e21',
        ensOrSecondary: 'nova.kurio.eth',
        type: 'walletconnect',
        referralCode: 'KURIO-ANA',
        email: 'colecionador@kurio.test',
        ensName: 'nova',
        connected: false,
      },
    },
  },
  {
    id: 'usr_bruno',
    username: 'bruno.nft',
    email: 'segundo@kurio.test',
    password: 'Kurio@456',
    displayName: 'Bruno Costa',
    ensName: 'bruno',
    walletNickname: 'Cofre',
    wallets: {
      primary: {
        displayName: 'Bruno Costa',
        nickname: 'Cofre',
        network: 'ethereum',
        profileName: 'bruno.nft',
        address: '0x3C7d1E9a5B2f8D4c6A0e1F7b9D3a5C8e2B4f6A10',
        ensOrSecondary: '',
        type: 'coinbase',
        referralCode: 'KURIO-BRU',
        email: 'segundo@kurio.test',
        ensName: 'bruno',
        connected: true,
      },
      secondary: null,
    },
  },
]

export const COUPONS: Record<string, { percentOff: number; expiresAt: string }> = {
  KURIO10: { percentOff: 10, expiresAt: '2030-01-01T00:00:00.000Z' },
  GENESIS20: { percentOff: 20, expiresAt: '2030-01-01T00:00:00.000Z' },
  VERAO2025: { percentOff: 15, expiresAt: '2025-03-01T00:00:00.000Z' },
}

/** Taxa de rede estimada por pedido (ETH). */
export const NETWORK_FEE = '0.016'
