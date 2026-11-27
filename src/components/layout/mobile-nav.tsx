import { Link, useRouterState } from '@tanstack/react-router'
import { HeartIcon, HomeIcon, ShoppingCartIcon, UserIcon } from 'lucide-react'
import { useCart } from '@/api/queries'
import { cn } from '@/lib/utils'

/** Barra de navegação inferior (frames mobile do Figma). */
export function MobileNav() {
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const cart = useCart()
  const count = cart.data?.items.reduce((acc, i) => acc + i.quantity, 0) ?? 0
  const item = (active: boolean) =>
    cn('flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] font-semibold', active ? 'text-accent' : 'text-foreground/75')
  return (
    <nav aria-label="Navegação inferior" className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 backdrop-blur md:hidden">
      <div className="flex">
        <Link to="/" className={item(pathname === '/')}>
          <HomeIcon className="size-5" aria-hidden />
          Início
        </Link>
        <Link to="/perfil/favoritos" className={item(pathname === '/perfil/favoritos')}>
          <HeartIcon className="size-5" aria-hidden />
          Favoritos
        </Link>
        <Link to="/carrinho" className={cn(item(pathname === '/carrinho'), 'relative')} aria-label={`Carrinho, ${count} itens`}>
          <ShoppingCartIcon className="size-5" aria-hidden />
          <span aria-hidden>Carrinho</span>
          {count > 0 && (
            <span className="absolute left-1/2 top-1 ml-2 rounded-full bg-primary px-1.5 text-[9px] font-bold text-primary-foreground" aria-hidden>
              {count}
            </span>
          )}
        </Link>
        <Link to="/perfil" className={item(pathname.startsWith('/perfil') && pathname !== '/perfil/favoritos')}>
          <UserIcon className="size-5" aria-hidden />
          Perfil
        </Link>
      </div>
    </nav>
  )
}
