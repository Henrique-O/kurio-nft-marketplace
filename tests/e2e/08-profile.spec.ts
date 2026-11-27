import { ANA, expect, test } from './fixtures'

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAAHElEQVR4nGPk4uL6z0AEYBxVOKqQXgoZGBgYAMVvAhVRQsNjAAAAAElFTkSuQmCC',
  'base64',
)

test.describe('8. Perfil, avatar, senha e carteiras com validação', () => {
  test('edição de perfil valida campos e persiste após refresh', async ({ app, page }) => {
    await app.open('/')
    await app.login(ANA)
    await app.goto('/perfil')
    const name = page.getByLabel('Nome de exibição')
    await expect(name).toHaveValue(ANA.name)
    await name.fill('')
    await page.getByRole('textbox', { name: 'E-mail', exact: true }).fill('invalido')
    await page.getByRole('button', { name: 'Salvar perfil' }).click()
    await expect(page.getByText('Informe o nome de exibição.')).toBeVisible()
    await expect(name).toBeFocused()
    // Erro retornado pela API: e-mail de outro usuário.
    await name.fill('Ana Lima Souza')
    await page.getByRole('textbox', { name: 'E-mail', exact: true }).fill('segundo@kurio.test')
    await page.getByRole('button', { name: 'Salvar perfil' }).click()
    await expect(page.getByText('Este e-mail já está cadastrado.')).toBeVisible()
    await page.getByRole('textbox', { name: 'E-mail', exact: true }).fill('ana@kurio.test')
    await page.getByRole('button', { name: 'Salvar perfil' }).click()
    await expect(page.getByText('Perfil atualizado')).toBeVisible()
    await page.reload()
    await expect(page.getByLabel('Nome de exibição')).toHaveValue('Ana Lima Souza')
  })

  test('avatar: tipo inválido é recusado; imagem válida é salva e removida', async ({ app, page }) => {
    await app.open('/')
    await app.login(ANA)
    await app.goto('/perfil')
    const input = page.getByLabel('Escolher imagem de avatar')
    await input.setInputFiles({ name: 'doc.txt', mimeType: 'text/plain', buffer: Buffer.from('x') })
    await expect(page.getByText('Envie uma imagem PNG, JPG ou WebP.')).toBeVisible()
    await input.setInputFiles({ name: 'avatar.png', mimeType: 'image/png', buffer: PNG })
    await expect(page.getByText('Avatar atualizado')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Remover', exact: true })).toBeEnabled()
    await page.getByRole('button', { name: 'Remover', exact: true }).click()
    await expect(page.getByText('Avatar removido')).toBeVisible()
  })

  test('alteração de senha valida a senha atual', async ({ app, page }) => {
    await app.open('/')
    await app.login(ANA)
    await app.goto('/perfil')
    const form = page.getByRole('region', { name: 'Alterar senha' })
    await form.getByLabel('Senha atual').fill('errada')
    await form.getByLabel('Nova senha', { exact: true }).fill('NovaSenha123')
    await form.getByLabel('Confirmar nova senha').fill('NovaSenha123')
    await form.getByRole('button', { name: 'Salvar' }).click()
    await expect(form.getByText('Senha atual incorreta.')).toBeVisible()
    await form.getByLabel('Senha atual').fill(ANA.password)
    await form.getByRole('button', { name: 'Salvar' }).click()
    await expect(page.getByText('Senha alterada com sucesso')).toBeVisible()
  })

  test('carteiras: endereço inválido é rejeitado e a secundária é salva', async ({ app, page }) => {
    await app.open('/')
    await app.login(ANA)
    await app.goto('/perfil/carteiras')
    const primary = page.locator('[data-wallet-form="primary"]')
    await primary.getByLabel('Endereço da carteira').fill('0xabc')
    await primary.getByRole('button', { name: 'Salvar carteira' }).click()
    await expect(primary.getByText(/Endereço inválido/)).toBeVisible()
    // O formulário move o foco para o primeiro campo inválido; espera isso
    // acontecer antes de digitar, senão o texto pode cair no campo errado.
    await expect(primary.getByLabel('Endereço da carteira')).toBeFocused()
    await primary.getByLabel('Endereço da carteira').fill('0xA91F3c5e2B7d4F1a9C0e8B6d2A4f7E1c9B3dE82C')
    await primary.getByLabel('Apelido da carteira').fill('Principal 2')
    await primary.getByRole('button', { name: 'Salvar carteira' }).click()
    await expect(page.getByText('Carteira principal salva')).toBeVisible()

    await page.getByRole('button', { name: 'Editar' }).click()
    const secondary = page.locator('[data-wallet-form="secondary"]')
    await secondary.getByLabel('Apelido da carteira').fill('Cofre frio')
    await secondary.getByRole('button', { name: 'Salvar carteira' }).click()
    await expect(page.getByText('Carteira secundária salva')).toBeVisible()
    await page.reload()
    await expect(page.getByText(/Cofre frio/)).toBeVisible()
  })
})
