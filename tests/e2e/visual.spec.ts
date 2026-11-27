import { ANA, expect, test } from './fixtures'

/** Regressão visual com dados estáveis (cenário fast + reset). */
test.describe('Regressão visual', () => {

  test('início', async ({ app, page }) => {
    await app.open('/')
    await expect(page.getByTestId('catalog-grid').getByRole('listitem')).toHaveCount(9)
    await page.evaluate(() => document.fonts.ready)
    await expect(page).toHaveScreenshot('inicio.png', { fullPage: false, mask: [page.getByRole('button', { name: /painel de cenários/ })] })
  })

  test('detalhe', async ({ app, page }) => {
    await app.open('/nft/nft-042')
    await expect(page.getByTestId('detail-price')).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    await expect(page).toHaveScreenshot('detalhe.png', { mask: [page.getByRole('button', { name: /painel de cenários/ })] })
  })

  test('carrinho', async ({ app, page }) => {
    await app.open('/')
    await app.addFromDetail('nft-042', 2)
    await app.addFromDetail('nft-552')
    await expect(page.getByTestId('summary-total')).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    await expect(page).toHaveScreenshot('carrinho.png', { mask: [page.getByRole('button', { name: /painel de cenários/ }), page.locator('[data-sonner-toaster]')] })
  })

  test('pagamento', async ({ app, page }) => {
    await app.open('/')
    await app.login(ANA)
    await app.addFromDetail('nft-042')
    await app.goto('/pagamento')
    await expect(page.getByTestId('summary-total')).toBeVisible()
    await expect(page.getByLabel('Nome de exibição')).toHaveValue(ANA.name)
    await page.evaluate(() => document.fonts.ready)
    await expect(page).toHaveScreenshot('pagamento.png', { mask: [page.getByRole('button', { name: /painel de cenários/ }), page.locator('[data-sonner-toaster]')] })
  })
})
