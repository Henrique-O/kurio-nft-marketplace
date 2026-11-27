import { ANA, expect, test } from './fixtures'

test.describe('4. Favoritos, falha de mutation e recuperação', () => {
  test('favoritar é otimista e persiste para o usuário', async ({ app, page }) => {
    await app.open('/')
    await app.login(ANA)
    await app.goto('/nft/nft-009')
    const fav = page.getByRole('button', { name: app.isMobile() ? 'Favoritar' : /^Favoritar$/ }).first()
    await fav.click()
    await expect(page.getByRole('button', { name: /Favoritado|Remover dos favoritos/ }).first()).toBeVisible()
    await expect(page.getByText('Adicionado aos favoritos')).toBeVisible()
    await page.reload()
    await expect(page.getByRole('button', { name: /Favoritado|Remover dos favoritos/ }).first()).toBeVisible()
    await app.goto('/perfil/favoritos')
    await expect(page.getByRole('article', { name: 'Sage Nomad #009' })).toBeVisible()
  })

  test('falha na mutation desfaz o estado otimista e informa o usuário', async ({ app, page }) => {
    await app.open('/', 'favorites-fail')
    await app.login(ANA)
    await app.goto('/nft/nft-009')
    await page.getByRole('button', { name: /^Favoritar$/ }).first().click()
    await expect(page.getByText('Não foi possível favoritar')).toBeVisible()
    await expect(page.getByRole('button', { name: /^Favoritar$/ }).first()).toBeVisible()
    // Recuperação: falha resolvida, nova tentativa funciona (fecha o aviso, que no mobile cobre o topo).
    await page.getByRole('button', { name: 'Close toast' }).first().click()
    await app.config({ favoritesFail: false })
    await page.getByRole('button', { name: /^Favoritar$/ }).first().click()
    await expect(page.getByRole('button', { name: /Favoritado|Remover dos favoritos/ }).first()).toBeVisible()
  })

  test('visitante é levado ao login ao favoritar', async ({ app, page }) => {
    await app.open('/nft/nft-009')
    await page.getByRole('button', { name: /^Favoritar$/ }).first().click()
    await expect(page).toHaveURL(/\/entrar\?redirect=/)
  })
})
