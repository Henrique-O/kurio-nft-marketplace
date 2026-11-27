import { useQueryClient } from '@tanstack/react-query'
import { getRouteApi, Link } from '@tanstack/react-router'
import { CircleXIcon, ExternalLinkIcon, Loader2Icon } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { isApiError } from '@/api/client'
import type { Order } from '@/api/contracts'
import { useOrder } from '@/api/queries'
import { NftImage } from '@/components/nft-image'
import { ErrorState } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { saveAttempt } from '@/features/checkout/attempt'
import { EDITION_LABELS, NETWORK_LABELS } from '@/lib/labels'
import { formatEth } from '@/lib/money'
import { useSession } from '@/lib/session'
import { shortAddress } from '@/lib/utils'
import { NotFoundPage } from './not-found'

const route = getRouteApi('/auth/pedido/$orderId')

export function OrderPage() {
  const { orderId } = route.useParams()
  const order = useOrder(orderId)
  const session = useSession()
  const headingRef = useRef<HTMLHeadingElement>(null)
  const qc = useQueryClient()
  const status = order.data?.status

  // Pedido confirmado (via socket ou consulta REST): carrinho e estoque mudaram.
  useEffect(() => {
    if (status === 'confirmed') {
      void qc.invalidateQueries({ queryKey: ['cart'] })
      void qc.invalidateQueries({ queryKey: ['nfts'] })
    }
  }, [status, qc])

  useEffect(() => {
    document.title = status === 'confirmed' ? 'Pedido confirmado — Kurio' : status === 'rejected' ? 'Pagamento recusado — Kurio' : 'Processando pedido — Kurio'
    headingRef.current?.focus()
    // Pedido terminal: a tentativa de compra foi concluída.
    if ((status === 'confirmed' || status === 'rejected') && session) saveAttempt(session.user.id, null)
  }, [status, session])

  if (order.isError && isApiError(order.error) && (order.error.status === 404 || order.error.status === 403)) {
    return <NotFoundPage title="Pedido não encontrado" description="Este pedido não existe ou pertence a outra conta." />
  }

  return (
    <div className="container-page flex justify-center py-8 md:py-14">
      <div className="w-full max-w-[460px] overflow-hidden rounded-lg border border-border bg-surface shadow-2xl" aria-live="polite">
        {order.isError && !order.data ? (
          <ErrorState error={order.error} onRetry={() => order.refetch()} className="m-4" />
        ) : !order.data ? (
          <div className="flex flex-col gap-3 p-6" aria-busy="true">
            <Skeleton className="mx-auto size-16 rounded-full" />
            <Skeleton className="h-5 w-2/3 self-center" />
            <Skeleton className="h-24" />
          </div>
        ) : order.data.status === 'pending' ? (
          <Pending order={order.data} headingRef={headingRef} />
        ) : order.data.status === 'confirmed' ? (
          <Receipt order={order.data} headingRef={headingRef} />
        ) : (
          <Rejected order={order.data} headingRef={headingRef} />
        )}
        <div className="h-1.5 bg-primary" aria-hidden />
      </div>
    </div>
  )
}

type HeadingRef = React.RefObject<HTMLHeadingElement | null>

function Pending({ order, headingRef }: { order: Order; headingRef: HeadingRef }) {
  return (
    <div className="flex flex-col items-center gap-3 p-8 text-center" data-testid="order-pending">
      <Loader2Icon className="size-10 animate-spin text-accent" aria-hidden />
      <h1 ref={headingRef} tabIndex={-1} className="text-[16px] font-bold outline-none">
        Aguardando confirmação da rede
      </h1>
      <p className="text-[12px] text-muted">
        Seu pedido <strong className="text-foreground">{order.id.slice(0, 12)}</strong> foi recebido e está pendente. Você pode recarregar ou sair desta página: o status será atualizado sem criar outra compra.
      </p>
      <p className="text-[12px]">
        Total: <strong className="text-accent">{formatEth(order.total)}</strong>
      </p>
    </div>
  )
}

function Rejected({ order, headingRef }: { order: Order; headingRef: HeadingRef }) {
  return (
    <div className="flex flex-col items-center gap-3 p-8 text-center" data-testid="order-rejected">
      <CircleXIcon className="size-10 text-danger" aria-hidden />
      <h1 ref={headingRef} tabIndex={-1} className="text-[16px] font-bold outline-none">
        Pagamento recusado
      </h1>
      <p className="text-[12px] text-muted">{order.rejectionReason ?? 'A transação não foi concluída.'}</p>
      <p className="text-[12px] text-muted">Seus itens continuam no carrinho.</p>
      <div className="flex gap-2">
        <Button asChild>
          <Link to="/pagamento">Tentar novamente</Link>
        </Button>
        <Button asChild variant="ghost">
          <Link to="/carrinho">Ver carrinho</Link>
        </Button>
      </div>
    </div>
  )
}

function ThankYouArt() {
  return (
    <svg viewBox="0 0 120 96" width="96" height="76" aria-hidden className="mx-auto">
      <rect x="20" y="30" width="80" height="56" rx="4" fill="#3a2716" stroke="#d0915c" strokeWidth="2" />
      <path d="M20 34 60 62 100 34" fill="none" stroke="#d0915c" strokeWidth="2" />
      <rect x="38" y="8" width="44" height="40" rx="3" fill="#f3ead8" />
      <text x="60" y="24" textAnchor="middle" fontSize="9" fontWeight="700" fill="#1a0f07" fontFamily="JetBrains Mono, monospace">
        THANK
      </text>
      <text x="60" y="36" textAnchor="middle" fontSize="9" fontWeight="700" fill="#1a0f07" fontFamily="JetBrains Mono, monospace">
        YOU
      </text>
    </svg>
  )
}

function Receipt({ order, headingRef }: { order: Order; headingRef: HeadingRef }) {
  const date = new Date(order.updatedAt).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })
  return (
    <div data-testid="order-confirmed">
      <div className="px-6 pb-4 pt-6 text-center">
        <ThankYouArt />
        <h1 ref={headingRef} tabIndex={-1} className="mt-3 text-[14px] font-bold outline-none">
          Seus NFTs agora estão na sua carteira
        </h1>
      </div>
      <dl className="grid grid-cols-2 gap-3 border-y border-border bg-surface-2 px-6 py-3 text-[11px] sm:grid-cols-4">
        <div>
          <dt className="font-bold">ID da transação</dt>
          <dd className="text-muted" data-testid="tx-hash">
            {order.txHash ? shortAddress(order.txHash) : '—'}
          </dd>
        </div>
        <div>
          <dt className="font-bold">Data</dt>
          <dd className="text-muted">{date}</dd>
        </div>
        <div>
          <dt className="font-bold">Total</dt>
          <dd className="text-muted">{formatEth(order.total)}</dd>
        </div>
        <div>
          <dt className="font-bold">Carteira</dt>
          <dd className="text-muted">{order.walletLabel.split(' · ')[1] ?? order.walletLabel}</dd>
        </div>
      </dl>
      <div className="px-6 py-4">
        <h2 className="mb-2 text-[12px] font-bold">Detalhes da transação</h2>
        <table className="w-full text-[12px]">
          <caption className="sr-only">Itens comprados</caption>
          <thead>
            <tr className="text-left">
              <th scope="col" className="pb-2 font-bold">
                NFTs
              </th>
              <th scope="col" className="pb-2 text-center font-bold">
                Edições
              </th>
              <th scope="col" className="pb-2 text-right font-bold">
                Subtotal
              </th>
            </tr>
          </thead>
          <tbody>
            {order.lines.map((l) => (
              <tr key={`${l.nftId}-${l.editionId}`}>
                <td className="py-1.5">
                  <div className="flex items-center gap-2">
                    <NftImage image={l.image} alt="" sizes="36px" className="w-9 shrink-0" />
                    <div>
                      <p className="font-bold">{l.name}</p>
                      <p className="text-[10px] text-muted">
                        ID do token: #{l.tokenId} · {EDITION_LABELS[l.editionKind]}
                      </p>
                    </div>
                  </div>
                </td>
                <td className="text-center text-muted">(x {l.quantity})</td>
                <td className="text-right font-bold text-accent">{formatEth(l.lineTotal)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="text-right">
            {order.coupon && (
              <tr>
                <td colSpan={2} className="pt-2">
                  Desconto ({order.coupon.code})
                </td>
                <td className="pt-2">(-) {formatEth(order.discount)}</td>
              </tr>
            )}
            <tr>
              <td colSpan={2} className="pt-2">
                Taxa de rede
              </td>
              <td className="pt-2">{formatEth(order.networkFee)}</td>
            </tr>
            <tr className="font-bold">
              <td colSpan={2} className="pt-1">
                Total
              </td>
              <td className="pt-1 text-accent" data-testid="receipt-total">
                {formatEth(order.total)}
              </td>
            </tr>
          </tfoot>
        </table>
        <p className="mt-4 border-t border-border pt-3 text-center text-[11px] text-muted">
          Transação confirmada na {NETWORK_LABELS[order.network]}. A propriedade foi transferida para sua carteira conectada e registrada na rede.
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {order.explorerUrl && (
            <Button asChild size="sm">
              <a href={order.explorerUrl} target="_blank" rel="noopener noreferrer">
                Ver no Etherscan <ExternalLinkIcon />
                <span className="sr-only">(link simulado, abre em nova aba)</span>
              </a>
            </Button>
          )}
          <Button asChild size="sm" variant="ghost">
            <Link to="/">Continuar explorando</Link>
          </Button>
        </div>
      </div>
    </div>
  )
}
