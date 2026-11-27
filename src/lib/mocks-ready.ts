/**
 * Promessa resolvida quando a camada de mocks está ativa (ou imediatamente,
 * quando desativada). Permite renderizar a interface sem esperar o MSW e
 * segurar apenas as chamadas de rede até a simulação estar pronta.
 */
let resolveReady: () => void = () => {}
export const mocksReady = new Promise<void>((resolve) => {
  resolveReady = resolve
})

export function markMocksReady() {
  resolveReady()
}
