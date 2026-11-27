import { ANA, expect, test } from './fixtures'
import { openReview } from './helpers'

test.describe('6. Compra completa, do catálogo ao recibo confirmado', () => {
  test('catálogo → detalhe → carrinho → pagamento → recibo', async ({ app, page }) => {
    await app.open('/')
    await app.login(ANA)
    await app.waitForAuthenticatedSocket()
    await page.getByTestId('catalog-grid').getByRole('link', { name: 'Emerald Ape #042' }).click()
    await expect(page).toHaveURL(/\/nft\/nft-042/)
    await page.getByRole('button', { name: app.isMobile() ? 'Comprar NFT' : 'COMPRAR', exact: true }).click()
    await expect(page).toHaveURL(/\/carrinho/)
    await page.getByRole('button', { name: 'Conectar e finalizar' }).click()
    await expect(page).toHaveURL(/\/pagamento/)

    const dialog = await openReview(page)
    await expect(dialog).toContainText('Emerald Ape #042')
    await dialog.getByTestId('confirm-order').click()

    await expect(page).toHaveURL(/\/pedido\//)
    await expect(page.getByTestId('order-pending')).toBeVisible()
    await expect(page.getByTestId('order-confirmed')).toBeVisible({ timeout: 10_000 })
    await expect(page.getByRole('heading', { name: 'Seus NFTs agora estão na sua carteira' })).toBeVisible()
    await expect(page.getByTestId('receipt-total')).toHaveText('1.206 ETH')
    await expect(page.getByTestId('tx-hash')).toContainText('0x')

    // Itens comprados saem do carrinho; recibo é um snapshot imutável.
    await app.setPrice('nft-042', '9.99', 'nft-042-1of50')
    await page.reload()
    await expect(page.getByTestId('receipt-total')).toHaveText('1.206 ETH')
    await app.goto('/carrinho')
    await expect(page.getByText('Seu carrinho está vazio')).toBeVisible()
    expect(await app.orders()).toHaveLength(1)
  })

  test('confirmação exige carteira conectada e campos válidos', async ({ app, page }) => {
    await app.open('/')
    await app.login(ANA)
    await app.addFromDetail('nft-009')
    await app.goto('/pagamento')
    await expect(page.getByLabel('Endereço da carteira')).not.toHaveValue('')
    await page.getByLabel('Endereço da carteira').fill('0x123')
    await page.getByRole('button', { name: 'Confirmar compra' }).click()
    await expect(page.getByText('Endereço inválido (0x + 40 caracteres hexadecimais).')).toBeVisible()
    await expect(page.getByLabel('Endereço da carteira')).toHaveAttribute('aria-invalid', 'true')

    // Seleciona a carteira "Reserva" (desconectada).
    await page.getByRole('radio', { name: /Reserva/ }).click()
    await page.getByRole('button', { name: 'Confirmar compra' }).click()
    await expect(page.getByText('Conecte a carteira selecionada para continuar.')).toBeVisible()
    await page.getByRole('button', { name: 'Conectar Reserva' }).click()
    await expect(page.getByRole('button', { name: 'Desconectar Reserva' })).toBeVisible()
    const dialog = await openReview(page)
    await expect(dialog).toContainText('Reserva')
  })
})
