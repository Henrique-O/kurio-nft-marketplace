import { Link, useNavigate, useRouterState } from '@tanstack/react-router'
import { HeartIcon, LogInIcon, LogOutIcon, SearchIcon, ShoppingCartIcon, UserIcon, WalletIcon } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useCart, useLogout } from '@/api/queries'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { outOfScope } from '@/lib/out-of-scope'
import { useSession } from '@/lib/session'
import { cn } from '@/lib/utils'
import { Avatar } from '../avatar'

export function Logo({ className }: { className?: string }) {
  return (
    <Link to="/" className={cn('text-[13px] font-bold tracking-[0.2em] text-foreground', className)} aria-label="Kurio — página inicial">
      KURIO
    </Link>
  )
}

export function Header() {
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const href = useRouterState({ select: (s) => s.location.href })
  const session = useSession()
  const cart = useCart()
  const logout = useLogout()
  const navigate = useNavigate()
  const [searchOpen, setSearchOpen] = useState(false)
  const count = cart.data?.items.reduce((acc, i) => acc + i.quantity, 0) ?? 0
  const marketActive = pathname.startsWith('/nft') || pathname.startsWith('/carrinho') || pathname.startsWith('/pagamento')

  const onSearch = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const q = String(new FormData(e.currentTarget).get('q') ?? '').trim()
    setSearchOpen(false)
    void navigate({ to: '/', search: { q: q || undefined }, hash: 'catalogo' })
  }

  const navLink = (active: boolean) =>
    cn('border-b-2 pb-1 text-[12px] font-semibold transition-colors', active ? 'border-primary text-accent' : 'border-transparent text-foreground/85 hover:text-foreground')

  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/95 backdrop-blur">
      <div className="container-page flex h-14 items-center justify-between gap-4">
        <Logo />
        <nav aria-label="Principal" className="hidden items-center gap-8 md:flex">
          <Link to="/" className={navLink(pathname === '/')}>
            Início
          </Link>
          <Link to="/" hash="catalogo" search={{ tab: 'all' }} className={navLink(marketActive)}>
            Mercado
          </Link>
          <button type="button" className={navLink(false)} onClick={() => outOfScope('A página Criadores')}>
            Criadores
          </button>
          <button type="button" className={navLink(false)} onClick={() => outOfScope('A página Aprenda')}>
            Aprenda
          </button>
        </nav>
        <div className="flex items-center gap-1.5">
          <Button variant="ghost" size="icon" aria-label="Buscar NFTs" onClick={() => setSearchOpen(true)} className="hidden md:inline-flex">
            <SearchIcon />
          </Button>
          <Button variant="ghost" size="icon" asChild className="relative hidden md:inline-flex">
            <Link to="/carrinho" aria-label={`Carrinho, ${count} ${count === 1 ? 'item' : 'itens'}`}>
              <ShoppingCartIcon />
              {count > 0 && (
                <span className="absolute right-0.5 top-0.5 flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold leading-4 text-primary-foreground" aria-hidden>
                  {count}
                </span>
              )}
            </Link>
          </Button>
          {session ? (
            <DropdownMenu>
              <DropdownMenuTrigger className="rounded-full" aria-label={`Menu da conta de ${session.user.displayName}`}>
                <Avatar name={session.user.displayName} src={session.user.avatarUrl} size={32} />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>
                  {session.user.displayName}
                  <span className="block text-[11px]">{session.user.email}</span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => navigate({ to: '/perfil' })}>
                  <UserIcon /> Dados do perfil
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => navigate({ to: '/perfil/carteiras' })}>
                  <WalletIcon /> Carteiras
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => navigate({ to: '/perfil/favoritos' })}>
                  <HeartIcon /> Lista de interesse
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => logout.mutate()}>
                  <LogOutIcon /> Sair
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Button variant="outline" size="sm" asChild>
              <Link to="/entrar" search={{ redirect: pathname === '/entrar' || pathname === '/cadastro' ? undefined : href }}>
                <LogInIcon /> Entrar
              </Link>
            </Button>
          )}
        </div>
      </div>
      <Dialog open={searchOpen} onOpenChange={setSearchOpen}>
        <DialogContent>
          <DialogTitle>Buscar NFTs</DialogTitle>
          <DialogDescription>Procure por nome ou número do token.</DialogDescription>
          <form onSubmit={onSearch} className="mt-3 flex gap-2" role="search">
            <label htmlFor="header-search" className="sr-only">
              Termo de busca
            </label>
            <Input id="header-search" name="q" placeholder="Ex.: Emerald Ape" autoFocus />
            <Button type="submit">Buscar</Button>
          </form>
        </DialogContent>
      </Dialog>
    </header>
  )
}
