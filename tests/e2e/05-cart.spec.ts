import { ANA, expect, test } from './fixtures'

test.describe('5. Carrinho, quantidades, remoção, cupom e persistência', () => {
  test('quantidades, remoção e resumo coerentes com a API', async ({ app, page }) => {
    await app.open('/')
    await app.addFromDetail('nft-042', 2)
    await app.addFromDetail('nft-009')
    const items = page.getByTestId('cart-item')
    await expect(items).toHaveCount(2)
    // 2 × 1.19 + 1.69 = 4.07; + taxa 0.016
    await expect(page.getByTestId('summary-subtotal')).toHaveText('4.07 ETH')
    await expect(page.getByTestId('summary-total')).toHaveText('4.086 ETH')

    await page.getByRole('button', { name: 'Aumentar Quantidade de Sage Nomad #009' }).click()
    await expect(page.getByTestId('summary-subtotal')).toHaveText('5.76 ETH')
    await page.getByRole('button', { name: 'Remover Emerald Ape #042 do carrinho' }).click()
    await expect(items).toHaveCount(1)
    await expect(page.getByTestId('summary-subtotal')).toHaveText('3.38 ETH')
  })

  test('cupom inválido, expirado e válido', async ({ app, page }) => {
    await app.open('/')
    await app.addFromDetail('nft-042')
    const coupon = page.getByLabel('Código promocional')
    await coupon.fill('NAOEXISTE')
    await page.getByRole('button', { name: 'Aplicar' }).click()
    await expect(page.getByText('Cupom inválido.')).toBeVisible()
    await coupon.fill('VERAO2025')
    await page.getByRole('button', { name: 'Aplicar' }).click()
    await expect(page.getByText('Este cupom expirou.')).toBeVisible()
    await coupon.fill('kurio10')
    await page.getByRole('button', { name: 'Aplicar' }).click()
    await expect(page.getByTestId('summary-discount')).toHaveText('(-) 0.119')
    await expect(page.getByTestId('summary-total')).toHaveText('1.087 ETH')
    await page.getByRole('button', { name: 'Remover cupom KURIO10' }).click()
    await expect(page.getByTestId('summary-total')).toHaveText('1.206 ETH')
  })

  test('carrinho persiste após refresh e itens do visitante são preservados no login', async ({ app, page }) => {
    await app.open('/')
    await app.addFromDetail('nft-552')
    await page.reload()
    await expect(page.getByTestId('cart-item')).toHaveCount(1)
    await page.getByRole('button', { name: 'Conectar e finalizar' }).click()
    await expect(page).toHaveURL(/\/entrar/)
    await app.login(ANA, '')
    await expect(page).toHaveURL(/\/pagamento/)
    await app.goto('/carrinho')
    await expect(page.getByTestId('cart-item').filter({ hasText: 'Neon Vessel #552' })).toBeVisible()
  })
})
