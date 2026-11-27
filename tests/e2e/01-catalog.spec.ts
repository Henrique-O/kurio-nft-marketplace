import { expect, test } from './fixtures'

test.describe('1. Busca, filtros, ordenação, paginação e histórico', () => {
  test('filtros combinados compõem a URL, reiniciam a paginação e sobrevivem a refresh/histórico', async ({ app, page }) => {
    test.skip(app.isMobile(), 'Filtros laterais no desktop; mobile coberto abaixo')
    await app.open('/')
    const grid = page.getByTestId('catalog-grid')
    await expect(grid.getByRole('listitem')).toHaveCount(9)

    // Paginação: vai para a página 2.
    await page.getByRole('button', { name: 'Página 2' }).click()
    await expect(page).toHaveURL(/page=2/)
    await expect(page.getByRole('button', { name: 'Página 2' })).toHaveAttribute('aria-current', 'page')

    // Filtro reinicia a paginação.
    const filters = page.getByRole('complementary', { name: 'Filtros do catálogo' })
    await filters.getByLabel(/Arte digital/).check()
    await expect(page).not.toHaveURL(/page=/)
    await expect(page).toHaveURL(/collections=/)
    await filters.getByLabel(/Ethereum/).check()
    await expect(page).toHaveURL(/networks=/)

    // Todos os resultados respeitam os filtros combinados (via detalhe dos chips).
    await expect(page.getByRole('list', { name: 'Filtros ativos' }).getByRole('button', { name: /Remover filtro/ })).toHaveCount(2)

    // Ordenação por menor preço.
    await page.getByRole('combobox', { name: 'Ordenar por' }).click()
    await page.getByRole('option', { name: 'Menor preço' }).click()
    await expect(page).toHaveURL(/sort=price-asc/)
    await expect(grid).not.toHaveClass(/opacity-60/)
    await expect(grid).toHaveAttribute('aria-busy', 'false')
    const prices = await grid.locator('article .text-accent').allTextContents()
    const values = prices.map((p) => Number.parseFloat(p))
    expect(values.length).toBeGreaterThan(0)
    expect([...values].sort((a, b) => a - b)).toEqual(values)

    // Refresh mantém o estado da URL.
    await page.reload()
    await expect(page.getByRole('combobox', { name: 'Ordenar por' })).toContainText('Menor preço')
    await expect(filters.getByLabel(/Arte digital/)).toBeChecked()

    // Histórico: voltar desfaz a ordenação, depois o filtro de rede.
    await page.goBack()
    await expect(page).not.toHaveURL(/sort=/)
    await page.goBack()
    await expect(page).not.toHaveURL(/networks=/)
    await expect(filters.getByLabel(/Ethereum/)).not.toBeChecked()
  })

  test('busca textual com resultado vazio e limpeza de filtros', async ({ app, page }) => {
    await app.open('/?q=zzz-inexistente')
    await expect(page.getByText('Nenhum NFT encontrado')).toBeVisible()
    await page.getByRole('button', { name: 'Limpar filtros' }).last().click()
    await expect(page.getByTestId('catalog-grid').getByRole('listitem')).toHaveCount(9)
  })

  test('busca pelo nome reflete os parâmetros enviados à API', async ({ app, page }) => {
    await app.open('/')
    const request = page.waitForRequest((r) => r.url().includes('/api/nfts?') && r.url().includes('q=Emerald'))
    if (app.isMobile()) {
      await page.getByRole('searchbox', { name: 'Explorar coleções' }).fill('Emerald')
    } else {
      await page.getByRole('button', { name: 'Buscar NFTs' }).click()
      await page.getByLabel('Termo de busca').fill('Emerald')
      await page.getByRole('button', { name: 'Buscar', exact: true }).click()
    }
    await request
    await expect(page).toHaveURL(/q=Emerald/)
    await expect(page.getByTestId('catalog-grid').locator('h3').first()).toContainText('Emerald')
    await expect(page.getByTestId('catalog-grid')).not.toHaveClass(/opacity-60/)
    const names = await page.getByTestId('catalog-grid').locator('h3').allTextContents()
    expect(names.length).toBeGreaterThan(0)
    for (const n of names) expect(n).toContain('Emerald')
  })

  test('respostas fora de ordem não sobrescrevem o resultado mais recente', async ({ app, page }) => {
    test.skip(app.isMobile(), 'Fluxo idêntico ao desktop')
    await app.open('/', 'out-of-order')
    await expect(page.getByTestId('catalog-grid').getByRole('listitem')).toHaveCount(9)
    const filters = page.getByRole('complementary', { name: 'Filtros do catálogo' })
    // Duas mudanças rápidas: a primeira resposta (lenta) chega depois da segunda.
    await filters.getByLabel(/Fotografia/).check()
    await filters.getByLabel(/Solana/).check()
    await expect(page).toHaveURL(/networks=/)
    await page.waitForTimeout(1800)
    const chips = page.getByRole('list', { name: 'Filtros ativos' }).getByRole('button', { name: /Remover filtro/ })
    await expect(chips).toHaveCount(2)
    await expect(page.getByRole('status').filter({ hasText: 'NFTs encontrados' })).toBeAttached()
    const status = await page.locator('p[role=status][aria-live=polite]').filter({ hasText: 'encontrados' }).textContent()
    // O total exibido corresponde à consulta com ambos os filtros.
    const total = Number(status?.match(/(\d+) NFTs/)?.[1])
    const api = await page.evaluate(async () => (await fetch('/api/nfts?collections=fotografia&networks=solana&pageSize=9')).json())
    expect(total).toBe(api.total)
  })
})
