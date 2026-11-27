import Big from 'big.js'
import type { Eth } from '@/api/contracts'

Big.DP = 18
Big.RM = Big.roundHalfEven

export const eth = (value: Eth | number | Big = '0') => new Big(value)

export const ZERO: Eth = '0'

export function add(...values: Eth[]): Eth {
  return values.reduce((acc, v) => acc.plus(v), new Big(0)).toString()
}

export function mul(value: Eth, qty: number): Eth {
  return new Big(value).times(qty).toString()
}

export function sub(a: Eth, b: Eth): Eth {
  return new Big(a).minus(b).toString()
}

export function cmp(a: Eth, b: Eth): number {
  return new Big(a).cmp(b)
}

/** Percentual (0-100) sobre um valor, arredondado em 6 casas. */
export function percentOf(value: Eth, percent: number): Eth {
  return new Big(value).times(percent).div(100).round(6, Big.roundHalfEven).toString()
}

/**
 * Formata ETH para exibição preservando a precisão: no mínimo 2 e no máximo
 * 6 casas decimais, sem zeros à direita desnecessários.
 */
export function formatEth(value: Eth, { suffix = true }: { suffix?: boolean } = {}): string {
  const fixed = new Big(value).toFixed(6)
  const [int, dec = ''] = fixed.split('.')
  let trimmed = dec.replace(/0+$/, '')
  if (trimmed.length < 2) trimmed = trimmed.padEnd(2, '0')
  const out = `${int}.${trimmed}`
  return suffix ? `${out} ETH` : out
}

export function isValidEthInput(value: string): boolean {
  return /^\d+(\.\d{1,18})?$/.test(value.trim())
}
