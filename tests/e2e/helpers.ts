import type { Page } from '@playwright/test'
import { expect } from './fixtures'

/** Abre a revisão no checkout (formulário já preenchido com perfil + carteira). */
export async function openReview(page: Page) {
  await expect(page.getByLabel('Nome de exibição')).not.toHaveValue('')
  await expect(page.getByTestId('summary-total')).toBeVisible()
  await page.getByRole('button', { name: 'Confirmar compra' }).click()
  const dialog = page.getByRole('dialog', { name: 'Revise seu pedido' })
  await expect(dialog).toBeVisible()
  return dialog
}
