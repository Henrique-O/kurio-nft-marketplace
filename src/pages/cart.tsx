import { Link, useNavigate } from '@tanstack/react-router'
import { AlertTriangleIcon, ChevronLeftIcon, ShoppingCartIcon, Trash2Icon, XIcon } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { isApiError } from '@/api/client'
import type { Cart, CartItem } from '@/api/contracts'
import { errorMessage, useApplyCoupon, useCart, useCatalog, useRemoveCartItem, useRemoveCoupon, useUpdateCartItem } from '@/api/queries'
import { NftCard, NftCardSkeleton } from '@/components/nft-card'
import { NftImage } from '@/components/nft-image'
import { QuantityStepper } from '@/components/quantity-stepper'
import { EmptyState, ErrorState } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useNftActions } from '@/features/catalog/use-nft-actions'
import { EDITION_LABELS } from '@/lib/labels'
import { formatEth } from '@/lib/money'
import { useSession } from '@/lib/session'
import { cn } from '@/lib/utils'

export function CartPage() {
  const cart = useCart()
  useEffect(() => {
    document.title = 'Carrinho — Kurio'
  }, [])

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
          <li aria-hidden>/</li>
          <li aria-current="page" className="text-muted">
            Carrinho
          </li>
        </ol>
      </nav>
      <div className="mb-4 flex items-center justify-center gap-3 md:hidden">
        <Link to="/" className="absolute left-4 flex size-8 items-center justify-center rounded-full bg-surface-2" aria-label="Voltar ao início">
          <ChevronLeftIcon className="size-4" />
        </Link>
        <h1 className="text-[16px] font-bold">Carrinho de NFTs</h1>
      </div>
      <h1 className="sr-only max-md:hidden">Carrinho de NFTs</h1>
      {cart.isError && !cart.data ? (
        <ErrorState error={cart.error} onRetry={() => cart.refetch()} retrying={cart.isFetching} title="Não foi possível carregar o carrinho" />
      ) : cart.isPending ? (
        <CartSkeleton />
      ) : cart.data.items.length === 0 ? (
        <EmptyState
          icon={<ShoppingCartIcon className="size-7 text-subtle" aria-hidden />}
          title="Seu carrinho está vazio"
          description="Explore o catálogo e adicione NFTs para continuar."
          action={
            <Button asChild>
              <Link to="/" hash="catalogo">
                Explorar NFTs
              </Link>
            </Button>
          }
        />
      ) : (
        <CartView cart={cart.data} refreshing={cart.isFetching} />
      )}
      <AlsoViewed />
    </div>
  )
}

function CartSkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]" data-testid="cart-skeleton" aria-busy="true">
      <div className="flex flex-col gap-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-[72px] w-full" />
        ))}
      </div>
      <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4">
        <Skeleton className="h-5 w-1/2" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-10 w-full" />
      </div>
    </div>
  )
}

function CartView({ cart, refreshing }: { cart: Cart; refreshing: boolean }) {
  const update = useUpdateCartItem()
  const remove = useRemoveCartItem()
  const session = useSession()
  const navigate = useNavigate()
  const blocking = cart.items.some((i) => i.available === 0 || i.quantity > i.available)

  const changeQty = (item: CartItem, quantity: number) =>
    update.mutate(
      { nftId: item.nftId, editionId: item.editionId, quantity },
      { onError: (e) => toast.error('Não foi possível alterar a quantidade', { description: errorMessage(e) }) },
    )

  const removeItem = (item: CartItem) =>
    remove.mutate(
      { nftId: item.nftId, editionId: item.editionId, name: item.name },
      { onError: (e) => toast.error('Não foi possível remover o item', { description: errorMessage(e) }) },
    )

  const checkout = () => {
    if (!session) {
      toast.message('Entre para finalizar a compra', { description: 'Seus itens continuarão no carrinho.' })
      void navigate({ to: '/entrar', search: { redirect: '/pagamento', reason: 'checkout' } })
      return
    }
    void navigate({ to: '/pagamento' })
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <section aria-labelledby="cart-items-title">
        <h2 id="cart-items-title" className="sr-only">
          Itens do carrinho
        </h2>
        <div className="hidden grid-cols-[1fr_100px_120px_100px_36px] gap-3 px-3 pb-2 text-[12px] font-bold md:grid" aria-hidden>
          <span>NFTs</span>
          <span>Preço</span>
          <span>Edições</span>
          <span>Total</span>
          <span />
        </div>
        <ul className={cn('flex flex-col gap-2 transition-opacity', refreshing && 'opacity-80')} aria-busy={refreshing}>
          {cart.items.map((item) => {
            const soldOut = item.available === 0
            const insufficient = !soldOut && item.quantity > item.available
            return (
              <li key={`${item.nftId}-${item.editionId}`} className="rounded-lg border border-border bg-surface p-3" data-testid="cart-item">
                <div className="grid grid-cols-[56px_1fr_auto] items-center gap-3 md:grid-cols-[1fr_100px_120px_100px_36px]">
                  <div className="col-span-2 flex items-center gap-3 md:col-span-1">
                    <Link to="/nft/$nftId" params={{ nftId: item.nftId }} className="w-14 shrink-0" tabIndex={-1} aria-hidden>
                      <NftImage image={item.image} alt="" sizes="56px" />
                    </Link>
                    <div className="min-w-0">
                      <Link to="/nft/$nftId" params={{ nftId: item.nftId }} className="block truncate text-[12px] font-bold hover:text-accent">
                        {item.name}
                      </Link>
                      <p className="text-[11px] text-muted">ID do token: #{item.tokenId}</p>
                      <p className="text-[11px] text-muted">Edição: {EDITION_LABELS[item.editionKind]}</p>
                      <p className="mt-1 font-bold text-accent md:hidden">{formatEth(item.lineTotal)}</p>
                    </div>
                  </div>
                  <p className="hidden text-[12px] md:block">
                    <span className="sr-only">Preço unitário: </span>
                    {formatEth(item.unitPrice)}
                    {item.previousUnitPrice && (
                      <span className="block text-[11px] text-subtle line-through">
                        <span className="sr-only">antes </span>
                        {formatEth(item.previousUnitPrice)}
                      </span>
                    )}
                  </p>
                  <div className="max-md:col-start-2 max-md:justify-self-start md:justify-self-start">
                    <QuantityStepper
                      value={item.quantity}
                      max={Math.max(1, Math.min(item.available, item.maxPerOrder))}
                      onChange={(q) => changeQty(item, q)}
                      disabled={update.isPending || soldOut}
                      label={`Quantidade de ${item.name}`}
                      size="sm"
                    />
                  </div>
                  <p className="hidden text-[12px] font-bold text-accent md:block">{formatEth(item.lineTotal)}</p>
                  <Button variant="ghost" size="icon-sm" onClick={() => removeItem(item)} disabled={remove.isPending} aria-label={`Remover ${item.name} do carrinho`} className="max-md:col-start-3 max-md:row-start-1 max-md:self-start">
                    <Trash2Icon />
                  </Button>
                </div>
                {(item.previousUnitPrice || soldOut || insufficient) && (
                  <p role="status" className={cn('mt-2 flex items-center gap-1.5 text-[11px]', soldOut || insufficient ? 'text-danger' : 'text-warning')}>
                    <AlertTriangleIcon className="size-3.5" aria-hidden />
                    {soldOut
                      ? 'Esta edição esgotou. Remova o item para continuar.'
                      : insufficient
                        ? `Apenas ${item.available} disponível(is). Ajuste a quantidade.`
                        : `Preço atualizado de ${formatEth(item.previousUnitPrice!)} para ${formatEth(item.unitPrice)}.`}
                  </p>
                )}
              </li>
            )
          })}
        </ul>
      </section>
      <CartSummary cart={cart} onCheckout={checkout} blocking={blocking} refreshing={refreshing} />
    </div>
  )
}

function CartSummary({ cart, onCheckout, blocking, refreshing }: { cart: Cart; onCheckout: () => void; blocking: boolean; refreshing: boolean }) {
  const apply = useApplyCoupon()
  const removeCoupon = useRemoveCoupon()
  const [code, setCode] = useState('')
  const [couponError, setCouponError] = useState<string | null>(null)

  const onApply = (e: FormEvent) => {
    e.preventDefault()
    setCouponError(null)
    if (!code.trim()) {
      setCouponError('Informe um código promocional.')
      return
    }
    apply.mutate(code.trim(), {
      onSuccess: () => setCode(''),
      onError: (err) => setCouponError(isApiError(err) ? (err.fields.code ?? err.message) : errorMessage(err)),
    })
  }

  return (
    <aside aria-labelledby="summary-title" className="h-fit rounded-lg border border-border bg-surface p-4 lg:sticky lg:top-20">
      <h2 id="summary-title" className="mb-3 text-[14px] font-bold">
        Resumo da carteira
      </h2>
      {cart.coupon ? (
        <div className="mb-3 flex items-center justify-between rounded-md border border-success/40 bg-success/10 px-3 py-2 text-[12px]">
          <span>
            Cupom <strong>{cart.coupon.code}</strong> ({cart.coupon.percentOff}% off)
          </span>
          <Button variant="ghost" size="icon-sm" onClick={() => removeCoupon.mutate()} disabled={removeCoupon.isPending} aria-label={`Remover cupom ${cart.coupon.code}`}>
            <XIcon />
          </Button>
        </div>
      ) : (
        <form onSubmit={onApply} className="mb-3 flex flex-col gap-1.5" noValidate>
          <label htmlFor="coupon" className="text-[12px] font-semibold">
            Código promocional
          </label>
          <div className="flex">
            <Input
              id="coupon"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Digite o código promocional"
              className="rounded-r-none"
              aria-invalid={couponError ? true : undefined}
              aria-describedby={couponError ? 'coupon-error' : undefined}
            />
            <Button type="submit" className="rounded-l-none" disabled={apply.isPending}>
              Aplicar
            </Button>
          </div>
          {couponError && (
            <p id="coupon-error" role="alert" className="text-[11px] text-danger">
              {couponError}
            </p>
          )}
        </form>
      )}
      <SummaryRows summary={cart.summary} refreshing={refreshing} />
      <Button className="mt-4 w-full" onClick={onCheckout} disabled={blocking}>
        Conectar e finalizar
      </Button>
      {blocking && <p className="mt-2 text-[11px] text-danger">Resolva os itens indisponíveis para continuar.</p>}
      <Button asChild variant="link" className="mt-2 w-full">
        <Link to="/" hash="catalogo">
          Continuar explorando
        </Link>
      </Button>
    </aside>
  )
}

export function SummaryRows({ summary, refreshing }: { summary: Cart['summary']; refreshing?: boolean }) {
  return (
    <dl className={cn('flex flex-col gap-2 text-[12px]', refreshing && 'opacity-70')} aria-live="polite" data-testid="summary">
      <div className="flex justify-between">
        <dt>Subtotal</dt>
        <dd data-testid="summary-subtotal">{formatEth(summary.subtotal)}</dd>
      </div>
      <div className="flex justify-between">
        <dt>Desconto do lançamento</dt>
        <dd data-testid="summary-discount">(-) {formatEth(summary.discount, { suffix: false })}</dd>
      </div>
      <div className="flex justify-between">
        <dt>
          Taxa de rede <span className="block text-[10px] text-accent">Taxa estimada</span>
        </dt>
        <dd>{formatEth(summary.networkFee)}</dd>
      </div>
      <div className="mt-1 flex justify-between border-t border-border pt-3 text-[14px] font-bold">
        <dt>Total</dt>
        <dd className="text-accent" data-testid="summary-total">
          {formatEth(summary.total)}
        </dd>
      </div>
    </dl>
  )
}

function AlsoViewed() {
  const list = useCatalog({ sort: 'popular', tab: 'all', page: 1, pageSize: 5 })
  const { favIds, toggleFavorite, quickAdd } = useNftActions()
  return (
    <section aria-labelledby="also-title" className="mt-12">
      <h2 id="also-title" className="mb-4 text-[14px] font-bold text-accent">
        Colecionadores também viram
      </h2>
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {list.isPending
          ? Array.from({ length: 5 }, (_, i) => (
              <li key={i}>
                <NftCardSkeleton />
              </li>
            ))
          : list.data?.items.map((n) => (
              <li key={n.id}>
                <NftCard nft={n} favorite={favIds.has(n.id)} onToggleFavorite={toggleFavorite} onQuickAdd={quickAdd} />
              </li>
            ))}
      </ul>
    </section>
  )
}
