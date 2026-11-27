import { ANA, BRUNO, expect, test } from './fixtures'

test.describe('3. Cadastro, login, expiração, logout e troca de usuário', () => {
  test('cadastro valida campos, trata conflito e cria a conta', async ({ app, page }) => {
    await app.open('/cadastro')
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('button', { name: 'Criar conta' }).click()
    await expect(dialog.getByText('Informe um e-mail válido.')).toBeVisible()
    await expect(dialog.getByLabel('Nome de usuário')).toHaveAttribute('aria-invalid', 'true')
    await expect(dialog.getByLabel('Nome de usuário')).toBeFocused()

    await dialog.getByLabel('Nome de usuário').fill('novo.colecionador')
    await dialog.getByLabel('E-mail').fill(ANA.email)
    await dialog.getByLabel('Senha', { exact: true }).fill('Senha1234')
    await dialog.getByLabel('Confirmar senha').fill('Senha1234')
    await dialog.getByRole('button', { name: 'Criar conta' }).click()
    await expect(dialog.getByText('Este e-mail já está cadastrado.')).toBeVisible()

    await dialog.getByLabel('E-mail').fill('novo@kurio.test')
    await dialog.getByRole('button', { name: 'Criar conta' }).click()
    await expect(page).toHaveURL(/\/perfil$/)
    await expect(page.getByLabel('Nome de usuário')).toHaveValue('novo.colecionador')
  })

  test('login inválido mostra erro; login válido retorna ao fluxo anterior', async ({ app, page }) => {
    await app.open('/carrinho')
    await app.goto('/entrar?redirect=%2Fcarrinho')
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('E-mail').fill(ANA.email)
    await dialog.getByLabel('Senha', { exact: true }).fill('errada123')
    await dialog.getByRole('button', { name: 'Entrar', exact: true }).click()
    await expect(dialog.getByRole('alert')).toContainText('E-mail ou senha incorretos')
    await dialog.getByLabel('Senha', { exact: true }).fill(ANA.password)
    await dialog.getByRole('button', { name: 'Entrar', exact: true }).click()
    await expect(page).toHaveURL(/\/carrinho$/)
  })

  test('rota privada exige login e preserva o destino', async ({ app, page }) => {
    await app.open('/perfil/carteiras')
    await expect(page).toHaveURL(/\/entrar\?redirect=/)
    await app.login(ANA, '')
    await expect(page).toHaveURL(/\/perfil\/carteiras$/)
  })

  test('expiração de sessão durante a navegação redireciona e permite retomar', async ({ app, page }) => {
    await page.clock.install()
    await app.open('/')
    await app.login(ANA)
    await app.goto('/perfil')
    await expect(page.getByLabel('Nome de exibição')).toHaveValue(ANA.name)
    // Avança o relógio além do TTL da sessão (30 min).
    await page.clock.fastForward('31:00')
    await page.getByRole('link', { name: 'Carteiras' }).first().click()
    await expect(page).toHaveURL(/\/entrar\?.*reason=expired/)
    await expect(page.getByRole('dialog')).toContainText('Sua sessão expirou')
    await app.login(ANA, '')
    await expect(page).toHaveURL(/\/perfil\/carteiras/)
  })

  test('logout e troca de usuário não vazam dados privados', async ({ app, page }) => {
    await app.open('/')
    await app.login(ANA)
    await app.goto('/perfil/favoritos')
    await expect(page.getByRole('article', { name: 'Neon Vessel #552' })).toBeVisible()
    await app.goto('/perfil')
    await page.getByRole('navigation', { name: 'Meu perfil' }).getByRole('button', { name: 'Sair' }).click()
    await expect(page).toHaveURL(/\/$/)
    // Dados privados foram removidos do armazenamento local.
    expect(await page.evaluate(() => localStorage.getItem('kurio:session'))).toBeNull()

    await app.login(BRUNO)
    await app.goto('/perfil/favoritos')
    await expect(page.getByText('Nenhum favorito ainda')).toBeVisible()
    await expect(page.getByRole('article', { name: 'Neon Vessel #552' })).toHaveCount(0)
    await app.goto('/perfil')
    await expect(page.getByLabel('Nome de exibição')).toHaveValue(BRUNO.name)
  })
})
