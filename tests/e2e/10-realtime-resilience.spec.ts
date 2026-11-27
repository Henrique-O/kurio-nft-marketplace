import { ANA, expect, test } from './fixtures'
import { openReview } from './helpers'

test.describe('10. Eventos duplicados/antigos, desconexão e retomada de pedido pendente', () => {
  test('eventos duplicados e antigos não regridem o estado', async ({ app, page }) => {
    await app.open('/nft/nft-042')
    await app.waitForSocket()
    await expect(page.getByTestId('detail-price')).toHaveText('1.19 ETH')
    await app.setPrice('nft-042', '1.33', 'nft-042-1of50')
    await expect(page.getByTestId('detail-price')).toHaveText('1.33 ETH')
    // Duplicata (mesmo eventId) e evento com versão antiga (preço 0.01).
    await page.evaluate(() => window.__kurioMock!.realtime.replayLast('nft.updated'))
    await page.evaluate(() => window.__kurioMock!.realtime.emitStale('nft.updated'))
    await page.waitForTimeout(500)
    await expect(page.getByTestId('detail-price')).toHaveText('1.33 ETH')
  })

  test('desconexão: aviso acessível e reconciliação via REST ao reconectar', async ({ app, page }) => {
    await app.open('/nft/nft-042')
    await app.waitForSocket()
    await page.evaluate(() => window.__kurioMock!.realtime.setOnline(false))
    await expect(page.getByTestId('realtime-offline')).toBeVisible({ timeout: 5_000 })
    // Mudança ocorre enquanto offline: evento é perdido.
    await app.setPrice('nft-042', '2.22', 'nft-042-1of50')
    await page.waitForTimeout(300)
    await expect(page.getByTestId('detail-price')).toHaveText('1.19 ETH')
    await page.evaluate(() => window.__kurioMock!.realtime.setOnline(true))
    await expect(page.getByTestId('realtime-offline')).toBeHidden({ timeout: 10_000 })
    await expect(page.getByTestId('detail-price')).toHaveText('2.22 ETH')
  })

  test('evento de pedido de outro usuário é ignorado', async ({ app, page }) => {
    await app.open('/')
    await app.login(ANA)
    await app.addFromDetail('nft-042')
    await app.goto('/pagamento')
    await app.config({ orderSettleMs: 60_000 })
    const dialog = await openReview(page)
    await dialog.getByTestId('confirm-order').click()
    await expect(page.getByTestId('order-pending')).toBeVisible()
    const orderId = page.url().split('/').pop()!
    await page.evaluate((id) => window.__kurioMock!.realtime.emitForeignOrder('usr_bruno', id), orderId)
    await page.waitForTimeout(500)
    await expect(page.getByTestId('order-pending')).toBeVisible()
  })

  test('pedido pendente sobrevive a refresh e desconexão sem nova compra', async ({ app, page }) => {
    await app.open('/')
    await app.login(ANA)
    await app.addFromDetail('nft-009')
    await app.goto('/pagamento')
    await app.config({ orderSettleMs: 4_000 })
    const dialog = await openReview(page)
    await dialog.getByTestId('confirm-order').click()
    await expect(page.getByTestId('order-pending')).toBeVisible()
    await page.evaluate(() => window.__kurioMock!.realtime.setOnline(false))
    await page.reload()
    await expect(page.getByTestId('order-pending').or(page.getByTestId('order-confirmed'))).toBeVisible()
    await page.evaluate(() => window.__kurioMock!.realtime.setOnline(true))
    await expect(page.getByTestId('order-confirmed')).toBeVisible({ timeout: 12_000 })
    expect(await app.orders()).toHaveLength(1)
  })
})
