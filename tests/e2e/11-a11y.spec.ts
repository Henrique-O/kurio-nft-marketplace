import { ANA, expect, test } from './fixtures'

test.describe('11. Teclado, foco de diálogos e validação de formulários', () => {
  test('link de pular conteúdo e navegação por teclado', async ({ app, page }) => {
    await app.open('/')
    await page.keyboard.press('Tab')
    const skip = page.getByRole('link', { name: 'Pular para o conteúdo' })
    await expect(skip).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.locator('#conteudo')).toBeFocused()
  })

  test('diálogo de login prende o foco e fecha com Escape', async ({ app, page }) => {
    await app.open('/entrar')
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    // O foco permanece dentro do diálogo ao tabular várias vezes.
    for (let i = 0; i < 15; i++) {
      await page.keyboard.press('Tab')
      expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true)
    }
    await page.keyboard.press('Escape')
    await expect(page).toHaveURL(/\/$/)
  })

  test('erros de validação ficam associados aos campos', async ({ app, page }) => {
    await app.open('/entrar')
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('E-mail').fill('invalido')
    await dialog.getByRole('button', { name: 'Entrar', exact: true }).click()
    const email = dialog.getByLabel('E-mail')
    await expect(email).toHaveAttribute('aria-invalid', 'true')
    await expect(email).toBeFocused()
    const describedBy = await email.getAttribute('aria-describedby')
    await expect(page.locator(`#${describedBy}`)).toHaveText('Informe um e-mail válido.')
  })

  test('sem overflow horizontal nas principais telas', async ({ app, page }) => {
    for (const path of ['/', '/nft/nft-042', '/carrinho', '/entrar']) {
      await app.open(path)
      await page.waitForLoadState('networkidle')
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      expect(overflow, `overflow em ${path}`).toBeLessThanOrEqual(0)
    }
    // Telas privadas (perfil, carteiras, lista de interesse e pagamento).
    await app.login(ANA)
    for (const path of ['/perfil', '/perfil/carteiras', '/perfil/favoritos', '/pagamento']) {
      await app.goto(path)
      await page.waitForLoadState('networkidle')
      await expect(page.locator('main')).not.toHaveAttribute('aria-busy', 'true')
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      expect(overflow, `overflow em ${path}`).toBeLessThanOrEqual(0)
    }
  })
})
