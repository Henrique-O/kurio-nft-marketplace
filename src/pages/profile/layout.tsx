import { Link, Outlet, useRouterState } from '@tanstack/react-router'
import { ActivityIcon, DownloadIcon, HeartIcon, LifeBuoyIcon, LogOutIcon, TagIcon, UserIcon, WalletIcon } from 'lucide-react'
import { useLogout } from '@/api/queries'
import { outOfScope } from '@/lib/out-of-scope'
import { cn } from '@/lib/utils'

export function ProfileLayout() {
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const logout = useLogout()
  const item = (active: boolean) =>
    cn(
      'flex w-full items-center gap-2.5 border-l-2 px-3 py-2 text-left text-[12px] transition-colors',
      active ? 'border-primary bg-primary/5 text-accent' : 'border-transparent text-foreground/85 hover:bg-surface-2 hover:text-foreground',
    )
  const links = [
    { to: '/perfil' as const, label: 'Dados do perfil', Icon: UserIcon },
    { to: '/perfil/carteiras' as const, label: 'Carteiras', Icon: WalletIcon },
    { to: '/perfil/favoritos' as const, label: 'Lista de interesse', Icon: HeartIcon },
  ]
  const outOfScopeItems = [
    { label: 'Atividade', Icon: ActivityIcon },
    { label: 'Ofertas', Icon: TagIcon },
    { label: 'Arquivos baixados', Icon: DownloadIcon },
    { label: 'Suporte', Icon: LifeBuoyIcon },
  ]
  return (
    <div className="container-page grid grid-cols-[minmax(0,1fr)] gap-6 py-6 md:grid-cols-[220px_minmax(0,1fr)] md:py-10">
      <nav aria-label="Meu perfil" className="h-fit min-w-0 rounded-lg border border-border bg-surface py-3">
        <p className="mb-2 px-3 text-[13px] font-bold">Meu perfil</p>
        <ul className="flex flex-col max-md:flex-row max-md:overflow-x-auto">
          {links.map(({ to, label, Icon }) => (
            <li key={to} className="max-md:shrink-0">
              <Link to={to} className={item(pathname === to)} aria-current={pathname === to ? 'page' : undefined}>
                <Icon className="size-3.5" aria-hidden /> {label}
              </Link>
            </li>
          ))}
          {outOfScopeItems.map(({ label, Icon }) => (
            <li key={label} className="max-md:hidden">
              <button type="button" className={item(false)} onClick={() => outOfScope(label)}>
                <Icon className="size-3.5" aria-hidden /> {label}
              </button>
            </li>
          ))}
          <li className="max-md:shrink-0">
            <button type="button" className={item(false)} onClick={() => logout.mutate()}>
              <LogOutIcon className="size-3.5 text-accent" aria-hidden /> Sair
            </button>
          </li>
        </ul>
      </nav>
      <div className="min-w-0">
        <Outlet />
      </div>
    </div>
  )
}
