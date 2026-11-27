import { expect, test } from './fixtures'

test.describe('2. Acesso direto ao detalhe e recurso inexistente', () => {
  test('acesso direto exibe o NFT, edições indisponíveis e limite de quantidade', async ({ app, page }) => {
    await app.open('/nft/nft-042')
    await expect(page.getByRole('heading', { level: 1, name: 'Emerald Ape #042' })).toBeVisible()
    await expect(page.getByTestId('detail-price')).toHaveText('1.19 ETH')
    // Edição 1/1 esgotada fica indisponível.
    await expect(page.getByRole('radio', { name: /^Edição 1\/1,/ })).toBeDisabled()
    // Trocar edição atualiza o preço.
    await page.getByRole('radio', { name: /^Edição 1\/10,/ }).click()
    await expect(page.getByTestId('detail-price')).toHaveText('1.90 ETH')
    // Limite: 3 disponíveis na 1/10.
    const plus = page.getByRole('button', { name: 'Aumentar Quantidade' }).first()
    await plus.click()
    await plus.click()
    await expect(plus).toBeDisabled()
    await expect(page.getByText('3 disponível(is)')).toBeVisible()
  })

  test('NFT inexistente exibe estado de não encontrado', async ({ app, page }) => {
    await app.open('/nft/nft-inexistente')
    await expect(page.getByRole('heading', { name: 'NFT não encontrado' })).toBeVisible()
    await page.getByRole('link', { name: 'Voltar ao início' }).click()
    await expect(page).toHaveURL(/\/$/)
  })

  test('rota inexistente exibe 404 e refresh em rota profunda funciona', async ({ app, page }) => {
    await app.open('/rota/que/nao/existe')
    await expect(page.getByRole('heading', { name: 'Página não encontrada' })).toBeVisible()
    await app.goto('/carrinho')
    await page.reload()
    await expect(page).toHaveTitle(/Carrinho/)
  })
})
