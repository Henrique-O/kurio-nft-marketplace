import { useEffect, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { isApiError } from '@/api/client'
import type { Wallet, WalletInput } from '@/api/contracts'
import { errorMessage, useSaveWallet, useWallets } from '@/api/queries'
import { FormField } from '@/components/form-field'
import { ErrorState } from '@/components/states'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { ADDRESS_RE, EMAIL_RE, ENS_RE, EnsInput, NetworkSelect, WalletTypeSelect } from '@/features/wallets/selects'
import { NETWORK_LABELS, WALLET_TYPE_LABELS } from '@/lib/labels'
import { shortAddress } from '@/lib/utils'

const EMPTY: WalletInput = {
  displayName: '',
  nickname: '',
  network: 'ethereum',
  profileName: '',
  address: '',
  ensOrSecondary: '',
  type: 'metamask',
  referralCode: '',
  email: '',
  ensName: '',
}

function toInput(w: Wallet | null): WalletInput {
  if (!w) return EMPTY
  const { id: _i, slot: _s, connected: _c, ...rest } = w
  return rest
}

function validateWallet(f: WalletInput) {
  const e: Record<string, string> = {}
  if (!f.displayName.trim()) e.displayName = 'Informe o nome de exibição.'
  if (!f.nickname.trim()) e.nickname = 'Informe um apelido para a carteira.'
  if (!f.network) e.network = 'Selecione uma rede.'
  if (!f.profileName.trim()) e.profileName = 'Informe o nome do perfil.'
  if (!ADDRESS_RE.test(f.address.trim())) e.address = 'Endereço inválido. Use 0x seguido de 40 caracteres hexadecimais.'
  if (!f.type) e.type = 'Selecione o tipo de carteira.'
  if (!f.referralCode.trim()) e.referralCode = 'Informe o código de indicação.'
  if (!EMAIL_RE.test(f.email.trim())) e.email = 'Informe um e-mail válido.'
  if (!ENS_RE.test(f.ensName.trim())) e.ensName = 'Informe um nome ENS válido (letras, números e hífen).'
  return e
}

export function WalletsPage() {
  const wallets = useWallets()
  const [editingSecondary, setEditingSecondary] = useState(false)
  useEffect(() => {
    document.title = 'Carteiras — Kurio'
  }, [])

  if (wallets.isError) return <ErrorState error={wallets.error} onRetry={() => wallets.refetch()} />
  if (!wallets.data)
    return (
      <div className="grid gap-4 sm:grid-cols-2" aria-busy="true">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-16" />
        ))}
      </div>
    )

  const { primary, secondary } = wallets.data
  return (
    <div className="flex flex-col gap-10">
      <section aria-labelledby="primary-title">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h1 id="primary-title" className="text-[14px] font-bold">
              Carteira principal
            </h1>
            <p className="text-[12px] text-muted">Estas carteiras ficam disponíveis no pagamento e para receber NFTs comprados.</p>
          </div>
          {primary && <Badge variant={primary.connected ? 'success' : 'muted'}>{primary.connected ? 'Conectada' : 'Desconectada'}</Badge>}
        </div>
        <WalletForm key={primary?.id ?? 'new-primary'} slot="primary" initial={toInput(primary)} />
      </section>

      <section aria-labelledby="secondary-title">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="secondary-title" className="text-[14px] font-bold">
              Carteira secundária
            </h2>
            {!secondary && !editingSecondary && <p className="text-[12px] text-muted">Você ainda não adicionou uma carteira secundária.</p>}
            {secondary && !editingSecondary && (
              <p className="text-[12px] text-muted">
                {secondary.nickname} · {shortAddress(secondary.address)} · {NETWORK_LABELS[secondary.network]} · {WALLET_TYPE_LABELS[secondary.type]}
              </p>
            )}
          </div>
          {!editingSecondary && (
            <Button
              variant="link"
              size="sm"
              onClick={() => {
                if (!primary) {
                  toast.error('Cadastre a carteira principal primeiro')
                  return
                }
                setEditingSecondary(true)
              }}
            >
              {secondary ? 'Editar' : 'Adicionar'}
            </Button>
          )}
        </div>
        {editingSecondary && (
          <WalletForm
            slot="secondary"
            initial={toInput(secondary)}
            primary={primary}
            onSaved={() => setEditingSecondary(false)}
            onCancel={() => setEditingSecondary(false)}
          />
        )}
      </section>
    </div>
  )
}

function WalletForm({
  slot,
  initial,
  primary,
  onSaved,
  onCancel,
}: {
  slot: 'primary' | 'secondary'
  initial: WalletInput
  primary?: Wallet | null
  onSaved?: () => void
  onCancel?: () => void
}) {
  const save = useSaveWallet()
  const [form, setForm] = useState<WalletInput>(initial)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [sameAsPrimary, setSameAsPrimary] = useState(false)
  const set = <K extends keyof WalletInput>(k: K) => (v: WalletInput[K]) => setForm((f) => ({ ...f, [k]: v }))
  const p = `${slot}-`

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    const v = validateWallet(form)
    setErrors(v)
    if (Object.keys(v).length) {
      requestAnimationFrame(() => (document.querySelector(`[data-wallet-form="${slot}"] [aria-invalid="true"]`) as HTMLElement | null)?.focus())
      return
    }
    save.mutate(
      { slot, body: form },
      {
        onSuccess: () => onSaved?.(),
        onError: (err) => {
          if (isApiError(err)) setErrors(err.fields)
          toast.error('Não foi possível salvar a carteira', { description: errorMessage(err) })
        },
      },
    )
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4 sm:grid-cols-2" data-wallet-form={slot}>
      {slot === 'secondary' && primary && (
        <div className="flex items-center gap-2 sm:col-span-2">
          <Checkbox
            id={`${p}same`}
            checked={sameAsPrimary}
            onCheckedChange={(v) => {
              const on = v === true
              setSameAsPrimary(on)
              if (on) setForm((f) => ({ ...toInput(primary), nickname: f.nickname, address: f.address, ensOrSecondary: f.ensOrSecondary, network: f.network }))
            }}
          />
          <label htmlFor={`${p}same`} className="text-[12px]">
            Igual à carteira principal (copia os dados do colecionador)
          </label>
        </div>
      )}
      <FormField label="Nome de exibição" required error={errors.displayName} id={`${p}displayName`}>
        <Input value={form.displayName} onChange={(e) => set('displayName')(e.target.value)} />
      </FormField>
      <FormField label="Apelido da carteira" required error={errors.nickname} id={`${p}nickname`}>
        <Input value={form.nickname} onChange={(e) => set('nickname')(e.target.value)} />
      </FormField>
      <FormField label="Rede" required error={errors.network} id={`${p}network`}>
        <NetworkSelect value={form.network} onChange={set('network')} />
      </FormField>
      <FormField label="Nome do perfil" required error={errors.profileName} id={`${p}profileName`}>
        <Input value={form.profileName} onChange={(e) => set('profileName')(e.target.value)} />
      </FormField>
      <FormField label="Endereço da carteira" required error={errors.address} id={`${p}address`}>
        <Input value={form.address} onChange={(e) => set('address')(e.target.value)} placeholder="Endereço 0x da carteira" spellCheck={false} />
      </FormField>
      <FormField label="ENS ou carteira secundária (opcional)" error={errors.ensOrSecondary} id={`${p}ensOrSecondary`}>
        <Input value={form.ensOrSecondary} onChange={(e) => set('ensOrSecondary')(e.target.value)} />
      </FormField>
      <FormField label="Tipo de carteira" required error={errors.type} id={`${p}type`}>
        <WalletTypeSelect value={form.type} onChange={set('type')} />
      </FormField>
      <FormField label="Código de indicação" required error={errors.referralCode} id={`${p}referralCode`}>
        <Input value={form.referralCode} onChange={(e) => set('referralCode')(e.target.value)} />
      </FormField>
      <FormField label="E-mail" required error={errors.email} id={`${p}email`}>
        <Input type="email" value={form.email} onChange={(e) => set('email')(e.target.value)} />
      </FormField>
      <FormField label="Nome ENS" required error={errors.ensName} id={`${p}ensName`}>
        <EnsInput value={form.ensName} onChange={set('ensName')} />
      </FormField>
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? 'Salvando…' : 'Salvar carteira'}
        </Button>
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancelar
          </Button>
        )}
      </div>
    </form>
  )
}
