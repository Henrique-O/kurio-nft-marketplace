import type { NetworkId, WalletType } from '@/api/contracts'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { NETWORK_LABELS, NETWORK_ORDER, WALLET_TYPE_LABELS } from '@/lib/labels'

type AriaProps = { id?: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string; 'aria-required'?: boolean }

/** Selects que repassam id/aria ao gatilho (compatível com FormField). */
export function NetworkSelect({ value, onChange, ...aria }: { value: NetworkId | '' | undefined; onChange: (v: NetworkId) => void } & AriaProps) {
  return (
    <Select value={value || undefined} onValueChange={(v) => onChange(v as NetworkId)}>
      <SelectTrigger {...aria}>
        <SelectValue placeholder="Selecione uma rede" />
      </SelectTrigger>
      <SelectContent>
        {NETWORK_ORDER.map((n) => (
          <SelectItem key={n} value={n}>
            {NETWORK_LABELS[n]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function WalletTypeSelect({ value, onChange, ...aria }: { value: WalletType | '' | undefined; onChange: (v: WalletType) => void } & AriaProps) {
  return (
    <Select value={value || undefined} onValueChange={(v) => onChange(v as WalletType)}>
      <SelectTrigger {...aria}>
        <SelectValue placeholder="Selecione uma carteira" />
      </SelectTrigger>
      <SelectContent>
        {(Object.keys(WALLET_TYPE_LABELS) as WalletType[]).map((t) => (
          <SelectItem key={t} value={t}>
            {WALLET_TYPE_LABELS[t]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function EnsInput({ value, onChange, ...aria }: { value: string; onChange: (v: string) => void } & AriaProps) {
  return (
    <div className="flex">
      <input
        {...aria}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="seunome"
        className="h-10 w-full min-w-0 rounded-l-md border border-border bg-surface px-3 text-[13px] placeholder:text-subtle focus-visible:border-primary focus-visible:outline-none aria-invalid:border-danger"
      />
      <span className="flex items-center rounded-r-md border border-l-0 border-border bg-surface-2 px-3 text-[12px] text-muted" aria-hidden>
        .eth
      </span>
    </div>
  )
}

export const ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export const ENS_RE = /^[a-z0-9-]{2,40}$/i
