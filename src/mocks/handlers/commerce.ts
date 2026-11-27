import { delay, http, HttpResponse } from 'msw'
import type {
  AddCartItemRequest,
  CatalogResponse,
  CatalogSort,
  CatalogTab,
  CollectionSlug,
  CreateOrderRequest,
  FavoritesResponse,
  FeaturedResponse,
  NetworkId,
  Order,
} from '@/api/contracts'
import { COLLECTION_ORDER, NETWORK_ORDER, WALLET_TYPE_LABELS } from '@/lib/labels'
import { cmp } from '@/lib/money'
import { uid } from '@/lib/utils'
import { getConfig, setConfig } from '../config'
import {
  buildQuote,
  bumpCart,
  db,
  findNft,
  getStoredCart,
  isNew,
  now,
  ownerKey,
  persist,
  quoteIsCurrent,
  renderCart,
  saveOrder,
  scheduleSettlement,
  settleDueOrders,
  toSummary,
  updateEdition,
  validateCoupon,
} from '../db'
import { API, authenticate, errorResponse, guestIdOf, networkGate, optionalAuth, readBody, required, validationError } from '../http'

let catalogRequestSeq = 0
let checkoutQuoteCount = 0

/** Resolve o dono do carrinho: usuário autenticado ou visitante (X-Guest-Id). */
function cartOwner(request: Request): { owner: string } | { response: Response } {
  const auth = optionalAuth(request)
  if (auth && 'response' in auth) return auth
  const owner = ownerKey(auth?.user.id ?? null, guestIdOf(request))
  if (!owner) return { response: errorResponse(400, 'VALIDATION_ERROR', 'Identificação do carrinho ausente.') }
  return { owner }
}

export const commerceHandlers = [
  // ------------------------------------------------------------------- NFTs
  http.get(`${API}/nfts`, async ({ request }) => {
    const seq = ++catalogRequestSeq
    const cfg = getConfig()
    // Respostas fora de ordem: requisições ímpares demoram mais que as seguintes.
    const gate = await networkGate(cfg.catalog === 'out-of-order' ? (seq % 2 === 1 ? 1400 : 0) : 0)
    if (gate) return gate
    if (cfg.catalogFailures > 0) {
      setConfig({ catalogFailures: cfg.catalogFailures - 1 })
      return errorResponse(503, 'TRANSIENT_FAILURE', 'Serviço temporariamente indisponível.')
    }
    const url = new URL(request.url)
    const q = (url.searchParams.get('q') ?? '').trim().toLowerCase()
    const collections = (url.searchParams.get('collections') ?? '').split(',').filter(Boolean) as CollectionSlug[]
    const networks = (url.searchParams.get('networks') ?? '').split(',').filter(Boolean) as NetworkId[]
    const minPrice = url.searchParams.get('minPrice')
    const maxPrice = url.searchParams.get('maxPrice')
    const sort = (url.searchParams.get('sort') ?? 'recent') as CatalogSort
    const tab = (url.searchParams.get('tab') ?? 'all') as CatalogTab
    const page = Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1)
    const pageSize = Math.min(48, Math.max(1, Number(url.searchParams.get('pageSize') ?? 9) || 9))

    if (minPrice && maxPrice && cmp(minPrice, maxPrice) > 0) {
      return validationError({ price: 'O preço mínimo deve ser menor que o máximo.' })
    }

    let all = db().nfts.map(toSummary)
    if (cfg.catalog === 'empty') all = []
    if (tab === 'new') all = all.filter(isNew)
    if (tab === 'trending') all = all.filter((n) => n.popularity >= 600)
    const byText = all.filter((n) => !q || n.name.toLowerCase().includes(q) || n.tokenId.includes(q))
    const byPrice = byText.filter(
      (n) => (!minPrice || cmp(n.price, minPrice) >= 0) && (!maxPrice || cmp(n.price, maxPrice) <= 0),
    )
    // Facetas calculadas considerando os demais filtros (padrão de busca facetada).
    const collectionFacet = COLLECTION_ORDER.map((value) => ({
      value,
      count: byPrice.filter((n) => n.collection === value && (!networks.length || networks.includes(n.network))).length,
    }))
    const networkFacet = NETWORK_ORDER.map((value) => ({
      value,
      count: byPrice.filter((n) => n.network === value && (!collections.length || collections.includes(n.collection))).length,
    }))
    const filtered = byPrice.filter(
      (n) => (!collections.length || collections.includes(n.collection)) && (!networks.length || networks.includes(n.network)),
    )
    filtered.sort((a, b) => {
      switch (sort) {
        case 'price-asc':
          return cmp(a.price, b.price) || a.id.localeCompare(b.id)
        case 'price-desc':
          return cmp(b.price, a.price) || a.id.localeCompare(b.id)
        case 'popular':
          return b.popularity - a.popularity || a.id.localeCompare(b.id)
        default:
          return b.listedAt.localeCompare(a.listedAt) || a.id.localeCompare(b.id)
      }
    })
    const prices = db().nfts.map((n) => n.price).sort(cmp)
    const total = filtered.length
    const totalPages = Math.max(1, Math.ceil(total / pageSize))
    const body: CatalogResponse = {
      items: filtered.slice((page - 1) * pageSize, page * pageSize),
      page,
      pageSize,
      total,
      totalPages,
      facets: {
        collections: collectionFacet,
        networks: networkFacet,
        priceRange: { min: prices[0] ?? '0', max: prices[prices.length - 1] ?? '0' },
      },
    }
    return HttpResponse.json(body)
  }),

  http.get(`${API}/nfts/featured`, async () => {
    const gate = await networkGate()
    if (gate) return gate
    const nfts = db().nfts
    const body: FeaturedResponse = {
      hero: ['nft-042', 'nft-009', 'nft-552'].map((id) => toSummary(findNft(id)!)),
      spotlight: toSummary(nfts.find((n) => n.image === 'sage-nomad' && n.id !== 'nft-009') ?? nfts[1]),
    }
    return HttpResponse.json(body)
  }),

  http.get(`${API}/nfts/:id`, async ({ params }) => {
    const gate = await networkGate()
    if (gate) return gate
    const nft = findNft(String(params.id))
    if (!nft) return errorResponse(404, 'NOT_FOUND', 'NFT não encontrado.')
    return HttpResponse.json(nft)
  }),

  // -------------------------------------------------------------- favoritos
  http.get(`${API}/favorites`, async ({ request }) => {
    const gate = await networkGate()
    if (gate) return gate
    const auth = authenticate(request)
    if ('response' in auth) return auth.response
    return HttpResponse.json<FavoritesResponse>({ nftIds: db().favorites[auth.user.id] ?? [] })
  }),

  http.put(`${API}/favorites/:nftId`, async ({ request, params }) => {
    const gate = await networkGate()
    if (gate) return gate
    const auth = authenticate(request)
    if ('response' in auth) return auth.response
    if (getConfig().favoritesFail) return errorResponse(500, 'INTERNAL_ERROR', 'Não foi possível salvar o favorito.')
    const id = String(params.nftId)
    if (!findNft(id)) return errorResponse(404, 'NOT_FOUND', 'NFT não encontrado.')
    const list = (db().favorites[auth.user.id] ??= [])
    if (!list.includes(id)) list.push(id)
    persist()
    return HttpResponse.json<FavoritesResponse>({ nftIds: list })
  }),

  http.delete(`${API}/favorites/:nftId`, async ({ request, params }) => {
    const gate = await networkGate()
    if (gate) return gate
    const auth = authenticate(request)
    if ('response' in auth) return auth.response
    if (getConfig().favoritesFail) return errorResponse(500, 'INTERNAL_ERROR', 'Não foi possível remover o favorito.')
    const id = String(params.nftId)
    db().favorites[auth.user.id] = (db().favorites[auth.user.id] ?? []).filter((f) => f !== id)
    persist()
    return HttpResponse.json<FavoritesResponse>({ nftIds: db().favorites[auth.user.id] })
  }),

  // --------------------------------------------------------------- carrinho
  http.get(`${API}/cart`, async ({ request }) => {
    const gate = await networkGate()
    if (gate) return gate
    const who = cartOwner(request)
    if ('response' in who) return who.response
    return HttpResponse.json(renderCart(who.owner))
  }),

  http.post(`${API}/cart/items`, async ({ request }) => {
    const gate = await networkGate()
    if (gate) return gate
    const who = cartOwner(request)
    if ('response' in who) return who.response
    const body = await readBody<AddCartItemRequest>(request)
    const nft = findNft(String(body.nftId))
    if (!nft) return errorResponse(404, 'NOT_FOUND', 'NFT não encontrado.')
    const edition = nft.editions.find((e) => e.id === body.editionId)
    if (!edition) return errorResponse(404, 'NOT_FOUND', 'Edição não encontrada.')
    const qty = Number(body.quantity)
    if (!Number.isInteger(qty) || qty < 1) return validationError({ quantity: 'A quantidade deve ser um número inteiro positivo.' })
    const cart = getStoredCart(who.owner)
    const existing = cart.lines.find((l) => l.nftId === nft.id && l.editionId === edition.id)
    const next = (existing?.quantity ?? 0) + qty
    if (edition.available === 0) return errorResponse(409, 'AVAILABILITY_CONFLICT', 'Esta edição está esgotada.')
    if (next > edition.available) {
      return errorResponse(409, 'AVAILABILITY_CONFLICT', `Apenas ${edition.available} unidade(s) disponível(is) desta edição.`, {
        details: { available: edition.available },
      })
    }
    if (next > nft.maxPerOrder) {
      return errorResponse(409, 'QUANTITY_LIMIT', `Limite de ${nft.maxPerOrder} unidade(s) por pedido.`, { details: { max: nft.maxPerOrder } })
    }
    if (existing) {
      existing.quantity = next
      existing.seenPrice = edition.price
    } else cart.lines.push({ nftId: nft.id, editionId: edition.id, quantity: qty, seenPrice: edition.price })
    bumpCart(cart)
    return HttpResponse.json(renderCart(who.owner), { status: 201 })
  }),

  http.patch(`${API}/cart/items/:nftId/:editionId`, async ({ request, params }) => {
    const gate = await networkGate()
    if (gate) return gate
    const who = cartOwner(request)
    if ('response' in who) return who.response
    const body = await readBody<{ quantity: number }>(request)
    const cart = getStoredCart(who.owner)
    const line = cart.lines.find((l) => l.nftId === params.nftId && l.editionId === params.editionId)
    if (!line) return errorResponse(404, 'NOT_FOUND', 'Item não está no carrinho.')
    const nft = findNft(line.nftId)!
    const edition = nft.editions.find((e) => e.id === line.editionId)!
    const qty = Number(body.quantity)
    if (!Number.isInteger(qty) || qty < 1) return validationError({ quantity: 'A quantidade deve ser um número inteiro positivo.' })
    if (qty > edition.available) {
      return errorResponse(409, 'AVAILABILITY_CONFLICT', `Apenas ${edition.available} unidade(s) disponível(is).`, { details: { available: edition.available } })
    }
    if (qty > nft.maxPerOrder) return errorResponse(409, 'QUANTITY_LIMIT', `Limite de ${nft.maxPerOrder} unidade(s) por pedido.`)
    line.quantity = qty
    bumpCart(cart)
    return HttpResponse.json(renderCart(who.owner))
  }),

  http.delete(`${API}/cart/items/:nftId/:editionId`, async ({ request, params }) => {
    const gate = await networkGate()
    if (gate) return gate
    const who = cartOwner(request)
    if ('response' in who) return who.response
    const cart = getStoredCart(who.owner)
    cart.lines = cart.lines.filter((l) => !(l.nftId === params.nftId && l.editionId === params.editionId))
    bumpCart(cart)
    return HttpResponse.json(renderCart(who.owner))
  }),

  http.put(`${API}/cart/coupon`, async ({ request }) => {
    const gate = await networkGate()
    if (gate) return gate
    const who = cartOwner(request)
    if ('response' in who) return who.response
    const body = await readBody<{ code: string }>(request)
    const code = (body.code ?? '').trim()
    if (!code) return validationError({ code: 'Informe um código promocional.' })
    const result = validateCoupon(code)
    if (result.issue?.type === 'COUPON_INVALID') return errorResponse(422, 'COUPON_INVALID', 'Cupom inválido.', { fields: { code: 'Cupom inválido.' } })
    if (result.issue?.type === 'COUPON_EXPIRED') return errorResponse(422, 'COUPON_EXPIRED', 'Este cupom expirou.', { fields: { code: 'Este cupom expirou.' } })
    const cart = getStoredCart(who.owner)
    cart.coupon = result.ok!.code
    bumpCart(cart)
    return HttpResponse.json(renderCart(who.owner))
  }),

  http.delete(`${API}/cart/coupon`, async ({ request }) => {
    const gate = await networkGate()
    if (gate) return gate
    const who = cartOwner(request)
    if ('response' in who) return who.response
    const cart = getStoredCart(who.owner)
    cart.coupon = null
    bumpCart(cart)
    return HttpResponse.json(renderCart(who.owner))
  }),

  // ---------------------------------------------------------------- cotação
  http.post(`${API}/quote`, async ({ request }) => {
    const gate = await networkGate()
    if (gate) return gate
    const auth = authenticate(request)
    if ('response' in auth) return auth.response
    const owner = ownerKey(auth.user.id, null)!
    const cart = getStoredCart(owner)
    if (cart.lines.length === 0) return errorResponse(422, 'VALIDATION_ERROR', 'Seu carrinho está vazio.')
    const quote = buildQuote(owner)
    // Cenários: alteração de preço/esgotamento logo após a cotação do checkout.
    const cfg = getConfig()
    if (cfg.checkout !== 'ok' && quote.lines.length > 0) checkoutQuoteCount += 1
    // Dispara na revalidação da revisão (2ª cotação), com o usuário prestes a confirmar.
    if (cfg.checkout !== 'ok' && quote.lines.length > 0 && checkoutQuoteCount >= 2) {
      const target = quote.lines[0]
      checkoutQuoteCount = 0
      setConfig({ checkout: 'ok' })
      setTimeout(() => {
        const edition = findNft(target.nftId)?.editions.find((e) => e.id === target.editionId)
        if (!edition) return
        if (cfg.checkout === 'price-change') {
          updateEdition(target.nftId, target.editionId, { price: (Number(edition.price) + 0.15).toFixed(2) })
        } else {
          updateEdition(target.nftId, target.editionId, { available: 0 })
        }
      }, 1200)
    }
    const { owner: _owner, ...publicQuote } = quote
    void _owner
    return HttpResponse.json(publicQuote)
  }),

  // ---------------------------------------------------------------- pedidos
  http.post(`${API}/orders`, async ({ request }) => {
    const gate = await networkGate()
    if (gate) return gate
    const auth = authenticate(request)
    if ('response' in auth) return auth.response
    const key = request.headers.get('idempotency-key')
    if (!key) return errorResponse(422, 'VALIDATION_ERROR', 'Header Idempotency-Key é obrigatório.')
    const body = await readBody<CreateOrderRequest>(request)
    const fingerprint = JSON.stringify([body.quoteId, body.walletId, body.provider, body.network])

    // Mesma tentativa: recupera o mesmo pedido. Conteúdo diferente: conflito.
    const record = db().idempotency[`${auth.user.id}:${key}`]
    if (record) {
      if (record.fingerprint !== fingerprint) {
        return errorResponse(409, 'IDEMPOTENCY_CONFLICT', 'Esta chave de idempotência já foi usada com outro conteúdo.')
      }
      settleDueOrders()
      const { idempotencyKey: _k, ...order } = db().orders[record.orderId]
      void _k
      return HttpResponse.json<Order>(order, { status: 200 })
    }

    const c = body.collector
    const fields: Record<string, string> = {}
    if (!c) fields.collector = 'Dados do colecionador ausentes.'
    if (!required(body.walletId)) fields.walletId = 'Selecione uma carteira.'
    if (Object.keys(fields).length) return validationError(fields)

    const quote = db().quotes[String(body.quoteId)]
    if (!quote || quote.owner !== `user:${auth.user.id}`) return errorResponse(404, 'NOT_FOUND', 'Cotação não encontrada.')
    if (!quoteIsCurrent(quote)) {
      const fresh = buildQuote(quote.owner)
      const { owner: _o, ...publicQuote } = fresh
      void _o
      const unavailable = fresh.issues.some((i) => i.type === 'UNAVAILABLE' || i.type === 'INSUFFICIENT')
      return errorResponse(
        409,
        unavailable ? 'AVAILABILITY_CONFLICT' : 'QUOTE_OUTDATED',
        unavailable ? 'Um item não está mais disponível na quantidade escolhida.' : 'Os valores mudaram. Revise e confirme novamente.',
        { details: { quote: publicQuote } },
      )
    }
    const store = db().wallets[auth.user.id]
    const wallet = [store?.primary, store?.secondary].find((w) => w?.id === body.walletId)
    if (!wallet) return validationError({ walletId: 'Carteira não encontrada.' })
    if (!wallet.connected) return errorResponse(409, 'WALLET_DISCONNECTED', 'Conecte a carteira antes de confirmar.')

    const order: Order & { idempotencyKey: string } = {
      id: uid('ord'),
      userId: auth.user.id,
      status: 'pending',
      lines: quote.lines.map((l) => ({ ...l })),
      coupon: quote.coupon,
      subtotal: quote.subtotal,
      discount: quote.discount,
      networkFee: quote.networkFee,
      total: quote.total,
      walletLabel: `${wallet.nickname} · ${WALLET_TYPE_LABELS[body.provider ?? wallet.type]}`,
      provider: body.provider ?? wallet.type,
      network: body.network ?? wallet.network,
      txHash: null,
      explorerUrl: null,
      rejectionReason: null,
      createdAt: new Date(now()).toISOString(),
      updatedAt: new Date(now()).toISOString(),
      version: 1,
      idempotencyKey: key,
    }
    saveOrder(order)
    db().idempotency[`${auth.user.id}:${key}`] = { key, userId: auth.user.id, fingerprint, orderId: order.id }
    persist()
    const cfg = getConfig()
    scheduleSettlement(order.id, cfg.orderSettleMs, cfg.payment)
    setTimeout(settleDueOrders, cfg.orderSettleMs + 10)

    const { idempotencyKey: _key, ...publicOrder } = order
    void _key
    if (cfg.orderTimeoutOnce) {
      // O pedido foi criado, mas a resposta chega depois do timeout do cliente.
      setConfig({ orderTimeoutOnce: false })
      await delay(15_000)
    }
    return HttpResponse.json<Order>(publicOrder, { status: 201 })
  }),

  http.get(`${API}/orders/:id`, async ({ request, params }) => {
    const gate = await networkGate()
    if (gate) return gate
    const auth = authenticate(request)
    if ('response' in auth) return auth.response
    settleDueOrders()
    const order = db().orders[String(params.id)]
    if (!order) return errorResponse(404, 'NOT_FOUND', 'Pedido não encontrado.')
    if (order.userId !== auth.user.id) return errorResponse(403, 'FORBIDDEN', 'Você não tem acesso a este pedido.')
    const { idempotencyKey: _k, ...publicOrder } = order
    void _k
    return HttpResponse.json<Order>(publicOrder)
  }),
]

