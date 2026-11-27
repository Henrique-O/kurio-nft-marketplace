import { expect, test } from './fixtures'

test.describe('12. Skeletons, falha e recuperação após nova tentativa', () => {
  test('skeletons durante carregamento lento', async ({ app, page }) => {
    await app.open('/', 'slow')
    await expect(page.getByTestId('catalog-skeleton')).toBeVisible()
    await expect(page.getByTestId('catalog-grid')).toBeVisible({ timeout: 10_000 })
    await app.goto('/nft/nft-042')
    await expect(page.getByTestId('detail-skeleton')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Emerald Ape #042' })).toBeVisible({ timeout: 10_000 })
    await app.goto('/carrinho')
    await expect(page.getByTestId('cart-skeleton')).toBeVisible()
  })

  test('falha 503 no catálogo exibe erro e recupera ao tentar novamente', async ({ app, page }) => {
    await app.open('/', 'catalog-error')
    await expect(page.getByRole('alert').filter({ hasText: 'Não foi possível carregar o catálogo' })).toBeVisible({ timeout: 15_000 })
    await page.getByRole('button', { name: 'Tentar novamente' }).click()
    await expect(page.getByTestId('catalog-grid').getByRole('listitem')).toHaveCount(9)
  })

  test('sem conexão: erro de rede com opção de tentar novamente', async ({ app, page }) => {
    await app.open('/', 'offline')
    await expect(page.getByText('Sem conexão com o servidor').first()).toBeVisible({ timeout: 15_000 })
    await app.config({ offline: false })
    await page.getByRole('button', { name: 'Tentar novamente' }).first().click()
    await expect(page.getByTestId('catalog-grid').getByRole('listitem')).toHaveCount(9)
  })
})
