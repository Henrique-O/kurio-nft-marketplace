import { ANA, expect, test } from './fixtures'
import { openReview } from './helpers'

test.describe('9. Alteração de preço/disponibilidade via Socket.IO durante o checkout', () => {
  test('preço muda no carrinho: interface informa e recalcula o resumo', async ({ app, page }) => {
    await app.open('/')
    await app.addFromDetail('nft-042')
    await app.waitForSocket()
    await expect(page.getByTestId('summary-total')).toHaveText('1.206 ETH')
    await app.setPrice('nft-042', '1.50', 'nft-042-1of50')
    await expect(page.getByText('Preço de Emerald Ape #042 atualizado')).toBeVisible()
    await expect(page.getByTestId('summary-total')).toHaveText('1.516 ETH')
    await expect(page.getByText('Preço atualizado de 1.19 ETH para 1.50 ETH.')).toBeVisible()
  })

  test('checkout impede confirmar com cotação desatualizada e exige nova confirmação', async ({ app, page }) => {
    await app.open('/')
    await app.login(ANA)
    await app.addFromDetail('nft-042')
    await app.goto('/pagamento')
    await app.waitForAuthenticatedSocket()
    const dialog = await openReview(page)
    await expect(dialog).toContainText('1.206 ETH')
    // O preço muda enquanto a revisão está aberta (evento pelo socket).
    await app.setPrice('nft-042', '1.40', 'nft-042-1of50')
    await expect(dialog.getByTestId('review-changes')).toContainText('1.19 ETH → 1.40 ETH')
    await expect(dialog).toContainText('1.416 ETH')
    await dialog.getByTestId('confirm-order').click()
    await expect(page).toHaveURL(/\/pedido\//)
    await expect(page.getByTestId('order-confirmed')).toBeVisible({ timeout: 10_000 })
    await expect(page.getByTestId('receipt-total')).toHaveText('1.416 ETH')
  })

  test('preço muda logo após a cotação (cenário price-change): servidor recusa e cliente re-confirma', async ({ app, page }) => {
    await app.open('/', 'price-change')
    await app.login(ANA)
    await app.addFromDetail('nft-009')
    await app.goto('/pagamento')
    const dialog = await openReview(page)
    // O servidor altera o preço 1,2s após a cotação; o socket avisa a interface.
    await expect(page.getByTestId('quote-stale')).toBeVisible({ timeout: 5_000 })
    await expect(dialog.getByTestId('review-changes')).toContainText('Sage Nomad #009')
    await dialog.getByTestId('confirm-order').click()
    await expect(page).toHaveURL(/\/pedido\//)
    expect(await app.orders()).toHaveLength(1)
  })

  test('edição esgota durante a compra: confirmação é bloqueada', async ({ app, page }) => {
    await app.open('/', 'sold-out')
    await app.login(ANA)
    await app.addFromDetail('nft-009')
    await app.goto('/pagamento')
    const dialog = await openReview(page)
    await expect(dialog.getByTestId('review-changes')).toContainText('esgotou', { timeout: 5_000 })
    await expect(dialog.getByTestId('confirm-order')).toBeDisabled()
  })
})
