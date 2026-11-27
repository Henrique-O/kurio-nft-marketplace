import { FlaskConicalIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

/**
 * Painel da camada de mocks (não faz parte do produto). Permite escolher
 * cenários, resetar os dados e disparar eventos no servidor simulado — os
 * eventos chegam à interface pelo socket.io-client, nunca direto no estado.
 */
export default function ScenarioPanel() {
  const qc = useQueryClient()
  const mock = window.__kurioMock
  const [scenario, setScenario] = useState(mock?.getScenario() ?? 'default')
  const [nftId, setNftId] = useState('nft-042')
  const [open, setOpen] = useState(false)
  // Também pode ser aberto pelo link do rodapé (mobile).
  useEffect(() => {
    const onOpen = () => setOpen(true)
    window.addEventListener('kurio:open-scenarios', onOpen)
    return () => window.removeEventListener('kurio:open-scenarios', onOpen)
  }, [])
  if (!mock) return null

  const apply = (name: string) => {
    mock.scenario(name)
    setScenario(name)
    toast.message(`Cenário: ${mock.scenarios[name]}`)
    void qc.invalidateQueries()
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button
          type="button"
          className="fixed bottom-4 right-3 z-30 hidden size-10 md:flex items-center justify-center rounded-full border border-border bg-surface-2 text-accent shadow-xl hover:bg-surface-3 "
          aria-label="Abrir painel de cenários simulados"
        >
          <FlaskConicalIcon className="size-4" />
        </button>
      </SheetTrigger>
      <SheetContent side="right" aria-describedby="scn-desc">
        <SheetTitle>Cenários simulados (MSW)</SheetTitle>
        <SheetDescription id="scn-desc">Ferramenta da demonstração para reproduzir sucesso, falhas e eventos em tempo real.</SheetDescription>
        <div className="flex flex-col gap-2">
          <label htmlFor="scn-select" className="text-[12px] font-semibold">
            Cenário ativo
          </label>
          <Select value={scenario} onValueChange={apply}>
            <SelectTrigger id="scn-select">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(mock.scenarios).map(([k, label]) => (
                <SelectItem key={k} value={k}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-2 border-t border-border pt-4">
          <p className="text-[12px] font-semibold">Eventos Socket.IO</p>
          <label htmlFor="scn-nft" className="text-[11px] text-muted">
            ID do NFT
          </label>
          <input id="scn-nft" value={nftId} onChange={(e) => setNftId(e.target.value)} className="h-9 rounded-md border border-border bg-surface px-2 text-[12px]" />
          <div className="grid grid-cols-2 gap-2">
            <Button size="sm" variant="secondary" onClick={() => {
              const n = mock.setPrice(nftId, (Math.round(Math.random() * 300 + 50) / 100).toFixed(2))
              if (n) toast.message(`Preço alterado no servidor: ${n.name}`)
            }}>
              Alterar preço
            </Button>
            <Button size="sm" variant="secondary" onClick={() => mock.setAvailability(nftId, 0)}>
              Esgotar edição
            </Button>
            <Button size="sm" variant="secondary" onClick={() => mock.realtime.replayLast()}>
              Reenviar último
            </Button>
            <Button size="sm" variant="secondary" onClick={() => mock.realtime.emitStale()}>
              Evento antigo
            </Button>
            <Button size="sm" variant="secondary" onClick={() => mock.realtime.setOnline(false)}>
              Derrubar socket
            </Button>
            <Button size="sm" variant="secondary" onClick={() => mock.realtime.setOnline(true)}>
              Restaurar socket
            </Button>
          </div>
        </div>
        <div className="flex flex-col gap-2 border-t border-border pt-4">
          <Button size="sm" variant="secondary" onClick={() => mock.expireSessions()}>
            Expirar sessões
          </Button>
          <Button
            size="sm"
            variant="danger"
            onClick={async () => {
              await mock.reset()
              setScenario('default')
              window.localStorage.removeItem('kurio:session')
              window.location.assign('/')
            }}
          >
            Resetar dados simulados
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  )
}
