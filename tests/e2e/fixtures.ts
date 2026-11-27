import { expect, test as base, type Page } from '@playwright/test'

export const ANA = { email: 'colecionador@kurio.test', password: 'Kurio@123', name: 'Ana Lima' }
export const BRUNO = { email: 'segundo@kurio.test', password: 'Kurio@456', name: 'Bruno Costa' }

type MockConfig = Record<string, unknown>

export class App {
  constructor(readonly page: Page) {}

  /** Abre uma rota com dados resetados e um cenário determinístico. */
  async open(path = '/', scenario = 'fast') {
    const sep = path.includes('?') ? '&' : '?'
    await this.page.goto(`${path}${sep}mockReset=1&scenario=${scenario}`)
    await this.page.waitForFunction(() => Boolean(window.__kurioMock))
    await this.page.locator('header').waitFor()
  }

  /** Navega sem resetar os dados (mantém estado simulado e sessão). */
  async goto(path: string) {
    await this.page.goto(path)
    await this.page.waitForFunction(() => Boolean(window.__kurioMock))
    await this.page.locator('header').waitFor()
  }

  async config(patch: MockConfig) {
    await this.page.evaluate((p) => window.__kurioMock!.setConfig(p), patch)
  }

  /** Espera o cliente Socket.IO concluir o handshake, não só abrir o WebSocket. */
  async waitForSocket() {
    await this.page.waitForFunction(() => window.__kurioMock?.realtime.connections().some((c) => c.ready) ?? false)
  }

  async waitForAuthenticatedSocket() {
    await this.page.waitForFunction(() => window.__kurioMock?.realtime.connections().some((c) => c.userId))
  }

  async setPrice(nftId: string, price: string, editionId?: string) {
    await this.page.evaluate(([id, p, e]) => window.__kurioMock!.setPrice(id!, p!, e), [nftId, price, editionId] as const)
  }

  async orders() {
    return this.page.evaluate(() => window.__kurioMock!.orders())
  }

  async login(user = ANA, from = '/entrar') {
    if (from) await this.goto(from)
    const dialog = this.page.getByRole('dialog')
    await dialog.getByLabel('E-mail').fill(user.email)
    await dialog.getByLabel('Senha', { exact: true }).fill(user.password)
    await dialog.getByRole('button', { name: 'Entrar', exact: true }).click()
    await expect(this.page.getByRole('dialog')).toBeHidden()
  }

  /** Adiciona um NFT pela página de detalhe (edição padrão). */
  async addFromDetail(nftId: string, qty = 1) {
    await this.goto(`/nft/${nftId}`)
    await expect(this.page.getByRole('heading', { level: 1 })).toBeVisible()
    const isMobile = (this.page.viewportSize()?.width ?? 1440) < 768
    for (let i = 1; i < qty; i++) {
      await this.page.getByRole('button', { name: 'Aumentar Quantidade' }).first().click()
    }
    await this.page.getByRole('button', { name: isMobile ? 'Comprar NFT' : 'COMPRAR', exact: true }).click()
    await expect(this.page).toHaveURL(/\/carrinho$/)
  }

  isMobile() {
    return (this.page.viewportSize()?.width ?? 1440) < 768
  }
}

export const test = base.extend<{ app: App }>({
  app: async ({ page }, provide) => {
    await provide(new App(page))
  },
})

export { expect }
