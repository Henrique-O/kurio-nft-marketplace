import { ANA, expect, test } from './fixtures'
import { openReview } from './helpers'

test.describe('7. Falha de pagamento, clique repetido e timeout com recuperação', () => {
  test('pagamento recusado mantém os itens no carrinho', async ({ app, page }) => {
    await app.open('/', 'payment-declined')
    await app.login(ANA)
    await app.addFromDetail('nft-042')
    await app.goto('/pagamento')
    const dialog = await openReview(page)
    await dialog.getByTestId('confirm-order').click()
    await expect(page.getByTestId('order-rejected')).toBeVisible({ timeout: 10_000 })
    await expect(page.getByRole('heading', { name: 'Pagamento recusado' })).toBeVisible()
    await page.getByRole('link', { name: 'Ver carrinho' }).click()
    await expect(page.getByTestId('cart-item')).toHaveCount(1)
  })

  test('clique repetido não cria pedidos duplicados', async ({ app, page }) => {
    await app.open('/')
    await app.login(ANA)
    await app.addFromDetail('nft-009')
    await app.goto('/pagamento')
    const dialog = await openReview(page)
    // Três cliques no mesmo tick, antes de a interface desabilitar o botão.
    await dialog.getByTestId('confirm-order').evaluate((el: HTMLElement) => {
      el.click()
      el.click()
      el.click()
    })
    await expect(page).toHaveURL(/\/pedido\//)
    expect(await app.orders()).toHaveLength(1)
  })

  test('timeout após criar o pedido: nova tentativa recupera o mesmo pedido', async ({ app, page }) => {
    test.setTimeout(60_000)
    await app.open('/', 'order-timeout')
    await app.login(ANA)
    await app.addFromDetail('nft-552')
    await app.goto('/pagamento')
    const dialog = await openReview(page)
    await dialog.getByTestId('confirm-order').click()
    // O cliente desiste após 6s; o pedido já existe no servidor.
    await expect(dialog.getByTestId('order-error')).toContainText('Não recebemos a confirmação', { timeout: 12_000 })
    const created = await app.orders()
    expect(created).toHaveLength(1)
    await dialog.getByRole('button', { name: 'Tentar novamente' }).click()
    await expect(page).toHaveURL(new RegExp(`/pedido/${created[0].id}`))
    expect(await app.orders()).toHaveLength(1)
  })

  test('refresh após timeout permite retomar sem duplicar', async ({ app, page }) => {
    test.setTimeout(60_000)
    await app.open('/', 'order-timeout')
    await app.login(ANA)
    await app.addFromDetail('nft-552')
    await app.goto('/pagamento')
    const dialog = await openReview(page)
    await dialog.getByTestId('confirm-order').click()
    await expect(dialog.getByTestId('order-error')).toBeVisible({ timeout: 12_000 })
    await page.reload()
    await page.getByRole('button', { name: 'Retomar pedido' }).click()
    await expect(page).toHaveURL(/\/pedido\//)
    expect(await app.orders()).toHaveLength(1)
  })
})
