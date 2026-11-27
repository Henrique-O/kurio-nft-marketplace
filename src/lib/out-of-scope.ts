import { toast } from 'sonner'

/**
 * Ações presentes no layout, mas fora do escopo do desafio. Em vez de
 * simular sucesso, informam claramente que não estão disponíveis.
 */
export function outOfScope(feature: string) {
  toast.message(`${feature} não está disponível nesta demonstração`, {
    description: 'Esta ação faz parte do layout, mas está fora do escopo do desafio.',
  })
}
