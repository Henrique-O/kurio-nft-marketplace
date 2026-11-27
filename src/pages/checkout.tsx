import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { AlertTriangleIcon, ChevronLeftIcon, Loader2Icon, PlugZapIcon, RefreshCwIcon, UnplugIcon } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { isApiError } from '@/api/client'
import type { CollectorData, CreateOrderRequest, NetworkId, Quote, Wallet, WalletType } from '@/api/contracts'
import { api } from '@/api/endpoints'
import { errorMessage, setOrderData, useCart, useProfile, useWalletConnection, useWallets } from '@/api/queries'
import { FormField } from '@/components/form-field'
import { NftImage } from '@/components/nft-image'
import { EmptyState, ErrorState } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { attemptFor, loadAttempt, loadDraft, saveAttempt, saveDraft, type CheckoutDraft } from '@/features/checkout/attempt'
import { ADDRESS_RE, EMAIL_RE, ENS_RE, EnsInput, NetworkSelect, WalletTypeSelect } from '@/features/wallets/selects'
import { EDITION_LABELS, NETWORK_LABELS, WALLET_TYPE_LABELS } from '@/lib/labels'
import { cmp, formatEth } from '@/lib/money'
import { realtime } from '@/lib/realtime'
import { useSession } from '@/lib/session'
import { cn, shortAddress } from '@/lib/utils'
import { SummaryRows } from './cart'

type Form = Required<Omit<CollectorData, 'note' | 'secondaryWallet'>> & { note: string; secondaryWallet: string }

const EMPTY: Form = {
  displayName: '',
  username: '',
  network: 'ethereum',
  profileName: '',
  walletAddress: '',
  secondaryWallet: '',
  walletType: 'metamask',
  referralCode: '',
  email: '',
  ensName: '',
  note: '',
}

function validate(f: Form, wallet: Wallet | null): Record<string, string> {
  const e: Record<string, string> = {}
  if (!f.displayName.trim()) e.displayName = 'Informe o nome de exibição.'
  if (!/^[a-z0-9._-]{3,30}$/i.test(f.username.trim())) e.username = 'Nome de usuário inválido (3 a 30 caracteres).'
  if (!f.network) e.network = 'Selecione uma rede.'
  if (!f.profileName.trim()) e.profileName = 'Informe o nome do perfil.'
  if (!ADDRESS_RE.test(f.walletAddress.trim())) e.walletAddress = 'Endereço inválido (0x + 40 caracteres hexadecimais).'
  if (!f.walletType) e.walletType = 'Selecione o tipo de carteira.'
  if (!f.referralCode.trim()) e.referralCode = 'Informe o código de indicação.'
  if (!EMAIL_RE.test(f.email.trim())) e.email = 'Informe um e-mail válido.'
  if (!ENS_RE.test(f.ensName.trim())) e.ensName = 'Nome ENS inválido.'
  if (f.note.length > 280) e.note = 'Máximo de 280 caracteres.'
  if (!wallet) e.wallet = 'Selecione uma carteira cadastrada.'
  return e
}

function diffQuotes(prev: Quote | null, next: Quote): string[] {
  if (!prev) return []
  const changes: string[] = []
  for (const line of next.lines) {
    const before = prev.lines.find((l) => l.nftId === line.nftId && l.editionId === line.editionId)
    if (before && cmp(before.unitPrice, line.unitPrice) !== 0) changes.push(`${line.name}: ${formatEth(before.unitPrice)} → ${formatEth(line.unitPrice)}`)
  }
  for (const issue of next.issues) {
    if (issue.type === 'UNAVAILABLE') changes.push(`${issue.name} esgotou e foi retirado do pedido.`)
    if (issue.type === 'INSUFFICIENT') changes.push(`${issue.name}: apenas ${issue.available} disponível(is).`)
    if (issue.type === 'COUPON_EXPIRED' || issue.type === 'COUPON_INVALID') changes.push(`O cupom ${issue.code} não é mais válido.`)
  }
  if (cmp(prev.total, next.total) !== 0) changes.push(`Total: ${formatEth(prev.total)} → ${formatEth(next.total)}`)
  return changes
}

export function CheckoutPage() {
  const session = useSession()
  const userId = session!.user.id
  const qc = useQueryClient()
  const navigate = useNavigate()
  const cart = useCart()
  const profile = useProfile()
  const wallets = useWallets()
  const connection = useWalletConnection()

  const [form, setForm] = useState<Form>(EMPTY)
  const [walletId, setWalletId] = useState<string>('')
  const [provider, setProvider] = useState<WalletType>('metamask')
  const [useOther, setUseOther] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [quote, setQuote] = useState<Quote | null>(null)
  const [changes, setChanges] = useState<string[]>([])
  const [stale, setStale] = useState<string | null>(null)
  const [reviewOpen, setReviewOpen] = useState(false)
  const [submitError, setSubmitError] = useState<{ message: string; retryable: boolean } | null>(null)
  const [pendingAttempt, setPendingAttempt] = useState(() => loadAttempt(userId))
  const initialized = useRef(false)
  const quoteRef = useRef<Quote | null>(null)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    quoteRef.current = quote
  }, [quote])

  useEffect(() => {
    document.title = 'Pagamento — Kurio'
  }, [])

  // Preenche com perfil + carteira principal, priorizando o rascunho salvo.
  useEffect(() => {
    if (initialized.current || !profile.data || !wallets.data) return
    initialized.current = true
    setReady(true)
    const draft = loadDraft(userId)
    const primary = wallets.data.primary
    const chosen = (draft?.walletId && [wallets.data.primary, wallets.data.secondary].find((w) => w?.id === draft.walletId)) || primary
    setForm({
      ...EMPTY,
      displayName: profile.data.displayName,
      username: profile.data.username,
      email: profile.data.email,
      ensName: profile.data.ensName,
      profileName: chosen?.profileName ?? profile.data.username,
      network: chosen?.network ?? 'ethereum',
      walletAddress: chosen?.address ?? '',
      secondaryWallet: chosen?.ensOrSecondary ?? '',
      walletType: chosen?.type ?? 'metamask',
      referralCode: chosen?.referralCode ?? '',
      ...Object.fromEntries(Object.entries(draft ?? {}).filter(([k]) => k in EMPTY)),
    } as Form)
    setWalletId(chosen?.id ?? '')
    setProvider(draft?.provider ?? chosen?.type ?? 'metamask')
    setUseOther(Boolean(draft?.useOther))
    if (draft) toast.message('Retomamos os dados que você estava preenchendo.')
  }, [profile.data, wallets.data, userId])

  // Rascunho do formulário (preserva o contexto em expiração de sessão/refresh).
  useEffect(() => {
    if (!ready) return
    const draft: CheckoutDraft = { ...form, walletId, provider, useOther }
    saveDraft(userId, draft)
  }, [form, walletId, provider, useOther, userId, ready])

  const quoteMutation = useMutation({
    mutationFn: () => api.quote.create(),
    onSuccess: (next) => {
      const diff = diffQuotes(quoteRef.current, next)
      if (diff.length) setChanges(diff)
      setQuote(next)
    },
  })
  const { mutate: requestQuote } = quoteMutation

  useEffect(() => {
    if (cart.data && cart.data.items.length > 0 && !quote && !quoteMutation.isPending && !quoteMutation.isError) requestQuote()
  }, [cart.data, quote, requestQuote]) // eslint-disable-line react-hooks/exhaustive-deps

  // Tempo real: alteração de preço/estoque de um item do pedido invalida a cotação.
  useEffect(() => {
    return realtime.onNftChange((event) => {
      const q = quoteRef.current
      if (!q || !q.lines.some((l) => l.nftId === event.data.nftId)) return
      const name = q.lines.find((l) => l.nftId === event.data.nftId)?.name ?? 'Um item'
      setStale(`${name} teve preço ou disponibilidade alterados. Atualizamos a cotação: revise antes de confirmar.`)
      requestQuote()
    })
  }, [requestQuote])

  const savedWallets = [wallets.data?.primary, wallets.data?.secondary].filter(Boolean) as Wallet[]
  const wallet = savedWallets.find((w) => w.id === walletId) ?? null

  const selectWallet = useCallback((w: Wallet) => {
    setWalletId(w.id)
    setProvider(w.type)
    setForm((f) => ({ ...f, walletAddress: w.address, network: w.network, walletType: w.type, profileName: w.profileName, referralCode: w.referralCode, secondaryWallet: w.ensOrSecondary }))
  }, [])

  const set = <K extends keyof Form>(key: K) => (value: Form[K]) => setForm((f) => ({ ...f, [key]: value }))

  const orderBody = useMemo<CreateOrderRequest | null>(() => {
    if (!quote || !wallet) return null
    const { note, secondaryWallet, ...rest } = form
    return {
      quoteId: quote.id,
      walletId: wallet.id,
      provider,
      network: form.network as NetworkId,
      collector: { ...rest, note: note || undefined, secondaryWallet: secondaryWallet || undefined },
    }
  }, [quote, wallet, provider, form])

  const placeOrder = useMutation({
    mutationFn: async (body: CreateOrderRequest) => {
      const attempt = attemptFor(userId, body)
      setPendingAttempt(attempt)
      return api.orders.create(attempt.body, attempt.key)
    },
    onSuccess: (order) => {
      const attempt = loadAttempt(userId)
      if (attempt) saveAttempt(userId, { ...attempt, orderId: order.id })
      saveDraft(userId, null)
      setOrderData(qc, userId, order)
      void navigate({ to: '/pedido/$orderId', params: { orderId: order.id }, replace: true })
    },
    onError: (err) => {
      if (isApiError(err) && (err.code === 'QUOTE_OUTDATED' || err.code === 'AVAILABILITY_CONFLICT')) {
        const fresh = (err.details as { quote?: Quote } | undefined)?.quote
        if (fresh) {
          setChanges(diffQuotes(quoteRef.current, fresh))
          setQuote(fresh)
        } else requestQuote()
        saveAttempt(userId, null)
        setSubmitError({ message: err.message, retryable: false })
        qc.invalidateQueries({ queryKey: ['cart'] })
        return
      }
      if (isApiError(err) && (err.code === 'TIMEOUT' || err.code === 'NETWORK_ERROR' || err.isTransient)) {
        setSubmitError({ message: 'Não recebemos a confirmação a tempo. Seu pedido pode ter sido criado: tente novamente com segurança — não haverá cobrança duplicada.', retryable: true })
        return
      }
      if (isApiError(err) && err.code === 'IDEMPOTENCY_CONFLICT') {
        saveAttempt(userId, null)
      }
      setSubmitError({ message: errorMessage(err), retryable: false })
    },
  })

  const openReview = (e: FormEvent) => {
    e.preventDefault()
    const v = validate(form, wallet)
    setErrors(v)
    if (Object.keys(v).length) {
      toast.error('Revise os campos destacados')
      requestAnimationFrame(() => (document.querySelector('[aria-invalid="true"]') as HTMLElement | null)?.focus())
      return
    }
    if (!wallet?.connected) {
      setErrors({ wallet: 'Conecte a carteira selecionada para continuar.' })
      return
    }
    setSubmitError(null)
    setChanges([])
    setStale(null)
    // Revalida preço, disponibilidade, cupom e taxas antes da revisão.
    requestQuote(undefined, { onSuccess: () => setReviewOpen(true) })
  }

  const confirm = () => {
    if (!orderBody || quoteMutation.isPending) return
    setStale(null)
    setSubmitError(null)
    setChanges([])
    placeOrder.mutate(orderBody)
  }

  const retrySame = () => {
    const attempt = loadAttempt(userId)
    if (!attempt) return
    setSubmitError(null)
    placeOrder.mutate(attempt.body)
  }

  if (cart.isError && !cart.data) return <ErrorState className="container-page my-8" error={cart.error} onRetry={() => cart.refetch()} />
  if (cart.data && cart.data.items.length === 0 && !placeOrder.isPending && !reviewOpen) {
    return (
      <div className="container-page py-10">
        <EmptyState
          title="Não há itens para pagar"
          description="Seu carrinho está vazio."
          action={
            <Button asChild>
              <Link to="/" hash="catalogo">
                Explorar NFTs
              </Link>
            </Button>
          }
        />
        {pendingAttempt && !pendingAttempt.orderId && (
          <div role="status" className="mx-auto mt-4 flex max-w-md flex-col items-center gap-2 text-center text-[12px] text-warning">
            Uma tentativa de compra anterior não foi confirmada nesta tela. Retome para ver o status sem criar outro pedido.
            <Button size="sm" variant="outline" onClick={retrySame} disabled={placeOrder.isPending}>
              Retomar pedido
            </Button>
          </div>
        )}
        {pendingAttempt?.orderId && (
          <p className="mt-4 text-center text-[12px]">
            <Link to="/pedido/$orderId" params={{ orderId: pendingAttempt.orderId }} className="text-accent underline">
              Ver seu último pedido
            </Link>
          </p>
        )}
      </div>
    )
  }

  const loading = !ready || cart.isPending
  const blockingIssues = quote?.issues.filter((i) => i.type === 'UNAVAILABLE' || i.type === 'INSUFFICIENT') ?? []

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
            <Link to="/carrinho" className="hover:text-accent">
              Mercado
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li aria-current="page" className="text-muted">
            Pagamento
          </li>
        </ol>
      </nav>
      <div className="relative mb-4 flex items-center justify-center md:hidden">
        <Link to="/carrinho" className="absolute left-0 flex size-8 items-center justify-center rounded-full bg-surface-2" aria-label="Voltar ao carrinho">
          <ChevronLeftIcon className="size-4" />
        </Link>
        <h1 className="text-[16px] font-bold">Pagamento com carteira</h1>
      </div>
      <h1 className="sr-only max-md:hidden">Pagamento</h1>

      {pendingAttempt && !pendingAttempt.orderId && !placeOrder.isPending && submitError?.retryable !== true && (
        <div role="status" className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-[12px] text-warning">
          Há uma tentativa de compra não concluída. Você pode retomá-la sem risco de pedido duplicado.
          <Button size="sm" variant="outline" onClick={retrySame}>
            Retomar pedido
          </Button>
        </div>
      )}
      {stale && (
        <p role="alert" className="mb-4 flex items-start gap-2 rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-[12px] text-warning" data-testid="quote-stale">
          <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" aria-hidden /> {stale}
        </p>
      )}

      <form onSubmit={openReview} noValidate className="grid gap-8 lg:grid-cols-[1fr_380px]">
        {/* No mobile a ordem segue o frame do Figma: carteira, provedor, total e
            confirmação primeiro; depois os NFTs e os dados do colecionador. */}
        <section aria-labelledby="collector-title">
          <h2 id="collector-title" className="mb-4 text-[14px] font-bold max-md:hidden">
            Perfil do colecionador
          </h2>
          <h2 className="sr-only md:hidden">Perfil do colecionador</h2>
          {loading ? (
            <div className="grid gap-4 sm:grid-cols-2">
              {Array.from({ length: 10 }, (_, i) => (
                <Skeleton key={i} className="h-16" />
              ))}
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Nome de exibição" required error={errors.displayName}>
                <Input value={form.displayName} onChange={(e) => set('displayName')(e.target.value)} autoComplete="name" />
              </FormField>
              <FormField label="Nome de usuário" required error={errors.username}>
                <Input value={form.username} onChange={(e) => set('username')(e.target.value)} autoComplete="username" />
              </FormField>
              <FormField label="Rede" required error={errors.network}>
                <NetworkSelect value={form.network} onChange={set('network')} />
              </FormField>
              <FormField label="Nome do perfil" required error={errors.profileName}>
                <Input value={form.profileName} onChange={(e) => set('profileName')(e.target.value)} />
              </FormField>
              <FormField label="Endereço da carteira" required error={errors.walletAddress}>
                <Input value={form.walletAddress} onChange={(e) => set('walletAddress')(e.target.value)} placeholder="Endereço 0x da carteira" spellCheck={false} />
              </FormField>
              <FormField label="ENS ou carteira secundária (opcional)" error={errors.secondaryWallet}>
                <Input value={form.secondaryWallet} onChange={(e) => set('secondaryWallet')(e.target.value)} placeholder="ENS ou carteira secundária" />
              </FormField>
              <FormField label="Tipo de carteira" required error={errors.walletType}>
                <WalletTypeSelect value={form.walletType} onChange={set('walletType')} />
              </FormField>
              <FormField label="Código de indicação" required error={errors.referralCode}>
                <Input value={form.referralCode} onChange={(e) => set('referralCode')(e.target.value)} />
              </FormField>
              <FormField label="E-mail" required error={errors.email}>
                <Input type="email" value={form.email} onChange={(e) => set('email')(e.target.value)} autoComplete="email" />
              </FormField>
              <FormField label="Nome ENS" required error={errors.ensName}>
                <EnsInput value={form.ensName} onChange={set('ensName')} />
              </FormField>
              <div className="flex items-center gap-2 sm:col-span-2">
                <Checkbox
                  id="use-other"
                  checked={useOther}
                  disabled={!wallets.data?.secondary}
                  onCheckedChange={(v) => {
                    const on = v === true
                    setUseOther(on)
                    const target = on ? wallets.data?.secondary : wallets.data?.primary
                    if (target) selectWallet(target)
                  }}
                />
                <label htmlFor="use-other" className="text-[12px]">
                  Usar outra carteira?{' '}
                  {!wallets.data?.secondary && (
                    <span className="text-muted">
                      (cadastre uma carteira secundária em{' '}
                      <Link to="/perfil/carteiras" className="text-accent underline">
                        Carteiras
                      </Link>
                      )
                    </span>
                  )}
                </label>
              </div>
              <FormField label="Observação do colecionador (opcional)" error={errors.note} className="sm:col-span-2 sm:max-w-sm">
                <Textarea value={form.note} onChange={(e) => set('note')(e.target.value)} maxLength={300} />
              </FormField>
            </div>
          )}
        </section>

        <aside aria-labelledby="order-title" className="flex h-fit flex-col gap-4 max-md:order-first lg:sticky lg:top-20">
          <div className="rounded-lg border border-border bg-surface p-4 max-md:order-last">
            <div className="mb-3 flex justify-between text-[12px] font-bold">
              <h2 id="order-title">Seus NFTs</h2>
              <span aria-hidden>Subtotal</span>
            </div>
            {!quote ? (
              quoteMutation.isError ? (
                <ErrorState error={quoteMutation.error} onRetry={() => requestQuote()} title="Não foi possível calcular a cotação" className="py-6" />
              ) : (
                <div className="flex flex-col gap-2" aria-busy="true" data-testid="quote-skeleton">
                  {[0, 1, 2].map((i) => (
                    <Skeleton key={i} className="h-14" />
                  ))}
                  <Skeleton className="h-24" />
                </div>
              )
            ) : (
              <>
                <ul className={cn('flex flex-col gap-2', quoteMutation.isPending && 'opacity-60')} aria-busy={quoteMutation.isPending}>
                  {quote.lines.map((l) => (
                    <li key={`${l.nftId}-${l.editionId}`} className="grid grid-cols-[44px_1fr_auto] items-center gap-3 rounded-md bg-surface-2 p-2">
                      <NftImage image={l.image} alt="" sizes="44px" />
                      <div className="min-w-0">
                        <p className="truncate text-[12px] font-bold">{l.name}</p>
                        <p className="text-[11px] text-muted">
                          Edição {EDITION_LABELS[l.editionKind]} · (x {l.quantity})
                        </p>
                      </div>
                      <p className="text-[12px] font-bold text-accent">{formatEth(l.lineTotal)}</p>
                    </li>
                  ))}
                </ul>
                {blockingIssues.length > 0 && (
                  <p role="alert" className="mt-3 text-[12px] text-danger">
                    {blockingIssues.map((i) => ('name' in i ? `${i.name} indisponível na quantidade escolhida.` : '')).join(' ')}{' '}
                    <Link to="/carrinho" className="underline">
                      Ajustar carrinho
                    </Link>
                  </p>
                )}
                <p className="my-3 text-center text-[11px] text-muted">
                  Tem um código promocional?{' '}
                  <Link to="/carrinho" className="text-accent underline">
                    Aplique aqui
                  </Link>
                </p>
                <SummaryRows summary={quote} refreshing={quoteMutation.isPending} />
              </>
            )}
          </div>

          <fieldset className="rounded-lg border border-border bg-surface p-4" aria-describedby={errors.wallet ? 'wallet-error' : undefined}>
            <legend className="sr-only">Carteira conectada</legend>
            <p className="mb-3 flex justify-between text-[12px] font-bold">
              Carteira conectada
              <Link to="/perfil/carteiras" className="font-normal text-accent hover:underline">
                Gerenciar
              </Link>
            </p>
            {wallets.isPending ? (
              <Skeleton className="h-16" />
            ) : savedWallets.length === 0 ? (
              <p className="text-[12px] text-muted">
                Nenhuma carteira cadastrada.{' '}
                <Link to="/perfil/carteiras" className="text-accent underline">
                  Cadastrar carteira
                </Link>
              </p>
            ) : (
              <RadioGroup value={walletId} onValueChange={(id) => { const w = savedWallets.find((x) => x.id === id); if (w) { selectWallet(w); setUseOther(w.slot === 'secondary') } }}>
                {savedWallets.map((w) => (
                  <div key={w.id} className={cn('flex items-center gap-3 rounded-md border p-3', w.id === walletId ? 'border-primary/60 bg-primary/5' : 'border-border')}>
                    <RadioGroupItem value={w.id} id={`w-${w.id}`} aria-label={`${w.nickname}, ${shortAddress(w.address)}, rede ${NETWORK_LABELS[w.network]}`} />
                    <label htmlFor={`w-${w.id}`} className="min-w-0 flex-1 text-[12px]">
                      <span className="block font-bold">{w.nickname}</span>
                      <span className="block text-muted">{w.ensOrSecondary || shortAddress(w.address)}</span>
                      <span className="block text-muted">Rede {NETWORK_LABELS[w.network]}</span>
                    </label>
                    <Button
                      type="button"
                      size="sm"
                      variant={w.connected ? 'ghost' : 'outline'}
                      disabled={connection.isPending}
                      onClick={() => connection.mutate({ id: w.id, connect: !w.connected })}
                      aria-label={w.connected ? `Desconectar ${w.nickname}` : `Conectar ${w.nickname}`}
                    >
                      {connection.isPending && connection.variables?.id === w.id ? (
                        <Loader2Icon className="animate-spin" />
                      ) : w.connected ? (
                        <>
                          <UnplugIcon /> <span className="max-sm:sr-only">Conectada</span>
                        </>
                      ) : (
                        <>
                          <PlugZapIcon /> Conectar
                        </>
                      )}
                    </Button>
                  </div>
                ))}
              </RadioGroup>
            )}
            {errors.wallet && (
              <p id="wallet-error" role="alert" className="mt-2 text-[11px] text-danger">
                {errors.wallet}
              </p>
            )}
          </fieldset>

          <fieldset className="rounded-lg border border-border bg-surface p-4">
            <legend className="mb-3 text-center text-[12px] font-bold">Carteira e rede</legend>
            <RadioGroup value={provider} onValueChange={(v) => setProvider(v as WalletType)}>
              {(Object.keys(WALLET_TYPE_LABELS) as WalletType[]).map((t) => (
                <label key={t} htmlFor={`p-${t}`} className={cn('flex items-center justify-between rounded-md border px-3 py-2.5 text-[12px]', provider === t ? 'border-primary/60' : 'border-border')}>
                  <span className="flex items-center gap-2">
                    <span className="flex size-6 items-center justify-center rounded-full bg-surface-3 text-[10px] font-bold text-accent" aria-hidden>
                      {WALLET_TYPE_LABELS[t][0]}
                    </span>
                    {WALLET_TYPE_LABELS[t]}
                  </span>
                  <RadioGroupItem value={t} id={`p-${t}`} />
                </label>
              ))}
            </RadioGroup>
            <p className="mt-3 text-[11px] text-muted">Rede do pedido: {NETWORK_LABELS[form.network as NetworkId]}</p>
          </fieldset>

          {quote && (
            <p className="flex justify-between px-1 text-[13px] font-bold md:hidden">
              Total: <span className="text-accent">{formatEth(quote.total)}</span>
            </p>
          )}
          <Button type="submit" size="lg" disabled={!quote || quoteMutation.isPending || blockingIssues.length > 0 || placeOrder.isPending} className="max-md:rounded-full">
            {quoteMutation.isPending ? <Loader2Icon className="animate-spin" /> : null}
            Confirmar compra
          </Button>
        </aside>
      </form>

      <Dialog open={reviewOpen} onOpenChange={(o) => !placeOrder.isPending && setReviewOpen(o)}>
        <DialogContent className="max-w-lg" aria-describedby="review-desc">
          <DialogHeader>
            <DialogTitle>Revise seu pedido</DialogTitle>
            <DialogDescription id="review-desc">Confira itens, carteira e valores. A cotação abaixo é a referência para a compra.</DialogDescription>
          </DialogHeader>
          {changes.length > 0 && (
            <div role="alert" className="mb-3 rounded-md border border-warning/40 bg-warning/10 p-3 text-[12px] text-warning" data-testid="review-changes">
              <p className="mb-1 font-bold">Os valores mudaram desde a última revisão:</p>
              <ul className="list-inside list-disc">
                {changes.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
              <p className="mt-1">Confirme novamente para continuar.</p>
            </div>
          )}
          {quoteMutation.isPending && (
            <p role="status" className="mb-3 text-[12px] text-warning">
              Atualizando cotação… aguarde para confirmar.
            </p>
          )}
          {quote && (
            <>
              <ul className="mb-3 flex flex-col gap-1.5 text-[12px]">
                {quote.lines.map((l) => (
                  <li key={`${l.nftId}-${l.editionId}`} className="flex justify-between gap-2">
                    <span>
                      {l.name} <span className="text-muted">({l.quantity}× {formatEth(l.unitPrice)})</span>
                    </span>
                    <span className="font-bold">{formatEth(l.lineTotal)}</span>
                  </li>
                ))}
              </ul>
              <SummaryRows summary={quote} />
              <p className="mt-3 text-[12px] text-muted">
                Carteira: <strong className="text-foreground">{wallet?.nickname}</strong> · {WALLET_TYPE_LABELS[provider]} · Rede {NETWORK_LABELS[form.network as NetworkId]}
              </p>
            </>
          )}
          {submitError && (
            <div role="alert" className="mt-3 rounded-md border border-danger/40 bg-danger/10 p-3 text-[12px] text-danger" data-testid="order-error">
              {submitError.message}
              {submitError.retryable && (
                <Button size="sm" variant="outline" className="mt-2 w-full" onClick={retrySame} disabled={placeOrder.isPending}>
                  <RefreshCwIcon /> Tentar novamente
                </Button>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setReviewOpen(false)} disabled={placeOrder.isPending}>
              Voltar
            </Button>
            <Button onClick={confirm} disabled={!orderBody || quoteMutation.isPending || placeOrder.isPending || submitError?.retryable === true || blockingIssues.length > 0} data-testid="confirm-order">
              {placeOrder.isPending ? (
                <>
                  <Loader2Icon className="animate-spin" /> Enviando pedido…
                </>
              ) : (
                'Confirmar compra'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <p className="sr-only" aria-live="assertive">
        {placeOrder.isPending ? 'Enviando pedido, aguarde.' : ''}
      </p>
    </div>
  )
}
