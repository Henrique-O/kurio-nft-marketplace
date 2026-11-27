import { Link } from '@tanstack/react-router'
import type { FormEvent, ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { outOfScope } from '@/lib/out-of-scope'
import { FacebookIcon, InstagramIcon, LinkedinIcon, XBrandIcon, YoutubeIcon } from '../brand-icons'

const FEATURES = [
  { letter: 'W', title: 'Segurança da carteira', text: 'Proteja sua carteira e colecione arte digital verificada com confiança.' },
  { letter: 'C', title: 'Criadores em destaque', text: 'Conheça artistas, estúdios e comunidades que moldam a cultura digital na rede.' },
  { letter: 'D', title: 'Alertas de lançamentos', text: 'Receba calendários de cunhagem, novidades de listas de acesso e análises do mercado.' },
]

function FooterLinkButton({ children, feature }: { children: ReactNode; feature: string }) {
  return (
    <button type="button" onClick={() => outOfScope(feature)} className="text-left text-[12px] text-muted hover:text-foreground">
      {children}
    </button>
  )
}

export function Footer() {
  const onNewsletter = (e: FormEvent) => {
    e.preventDefault()
    outOfScope('A inscrição na newsletter')
  }
  return (
    <footer className="mt-16">
      <div className="container-page">
        <div className="grid gap-6 rounded-t-lg border border-border bg-surface px-5 py-8 md:grid-cols-4 md:px-8">
          {FEATURES.map((f) => (
            <div key={f.title} className="flex flex-col gap-2 md:border-r md:border-border md:pr-6">
              <span className="flex size-10 items-center justify-center rounded-full bg-primary font-bold text-primary-foreground" aria-hidden>
                {f.letter}
              </span>
              <h2 className="text-[13px] font-bold">{f.title}</h2>
              <p className="text-[12px] text-muted">{f.text}</p>
            </div>
          ))}
          <form className="flex flex-col gap-2" onSubmit={onNewsletter} aria-labelledby="newsletter-title">
            <h2 id="newsletter-title" className="text-[13px] font-bold">
              Antecipe-se ao próximo lançamento
            </h2>
            <div className="flex">
              <label htmlFor="newsletter-email" className="sr-only">
                Seu e-mail
              </label>
              <Input id="newsletter-email" type="email" placeholder="digite seu e-mail…" className="rounded-r-none" />
              <Button type="submit" className="rounded-l-none">
                Enviar
              </Button>
            </div>
            <p className="text-[12px] text-muted">Receba lançamentos selecionados, histórias de criadores e novidades do mercado.</p>
          </form>
        </div>
        <div className="grid gap-2 bg-[#3a2716] px-5 py-4 text-[12px] sm:grid-cols-2 md:grid-cols-4 md:px-8">
          <span className="font-bold tracking-[0.2em]">KURIO</span>
          <span className="text-foreground/85">Feito para colecionadores, criadores e cultura</span>
          <a href="mailto:contato@email.com" className="text-foreground/85 hover:text-foreground">
            contato@email.com
          </a>
          <a href="tel:+551140028922" className="text-foreground/85 hover:text-foreground">
            +55 11 4002 8922
          </a>
        </div>
        <div className="grid gap-8 rounded-b-lg bg-surface px-5 py-8 sm:grid-cols-2 md:grid-cols-4 md:px-8">
          <nav aria-labelledby="footer-profile" className="flex flex-col gap-2">
            <h2 id="footer-profile" className="text-[13px] font-bold">
              Meu perfil
            </h2>
            <Link to="/perfil" className="text-[12px] text-muted hover:text-foreground">
              Meu perfil
            </Link>
            <FooterLinkButton feature="Minha coleção">Minha coleção</FooterLinkButton>
            <FooterLinkButton feature="Atividade">Atividade</FooterLinkButton>
            <FooterLinkButton feature="O estúdio do criador">Estúdio do criador</FooterLinkButton>
            <Link to="/perfil/favoritos" className="text-[12px] text-muted hover:text-foreground">
              Lista de interesse
            </Link>
          </nav>
          <nav aria-labelledby="footer-help" className="flex flex-col gap-2">
            <h2 id="footer-help" className="text-[13px] font-bold">
              Central de ajuda
            </h2>
            <FooterLinkButton feature="A central de ajuda">Central de ajuda</FooterLinkButton>
            <FooterLinkButton feature="O guia de compras">Como comprar NFTs</FooterLinkButton>
            <FooterLinkButton feature="O guia de segurança">Carteira e segurança</FooterLinkButton>
            <FooterLinkButton feature="A política do mercado">Política do mercado</FooterLinkButton>
            <FooterLinkButton feature="A denúncia de itens">Denunciar item</FooterLinkButton>
          </nav>
          <nav aria-labelledby="footer-collections" className="flex flex-col gap-2">
            <h2 id="footer-collections" className="text-[13px] font-bold">
              Coleções
            </h2>
            {(
              [
                ['arte-digital', 'Arte digital'],
                ['fotografia', 'Fotografia'],
                ['musica', 'Música'],
                ['arte-3d', 'Arte 3D'],
                ['utilidade', 'Utilidade'],
              ] as const
            ).map(([slug, label]) => (
              <Link key={slug} to="/" search={{ collections: [slug] }} hash="catalogo" className="text-[12px] text-muted hover:text-foreground">
                {label}
              </Link>
            ))}
          </nav>
          <div className="flex flex-col gap-3">
            <h2 className="text-[13px] font-bold">Redes sociais</h2>
            <ul className="flex gap-2">
              {[
                { label: 'Facebook', Icon: FacebookIcon, href: 'https://facebook.com' },
                { label: 'Instagram', Icon: InstagramIcon, href: 'https://instagram.com' },
                { label: 'X (Twitter)', Icon: XBrandIcon, href: 'https://x.com' },
                { label: 'LinkedIn', Icon: LinkedinIcon, href: 'https://linkedin.com' },
                { label: 'YouTube', Icon: YoutubeIcon, href: 'https://youtube.com' },
              ].map(({ label, Icon, href }) => (
                <li key={label}>
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${label} (abre em nova aba)`}
                    className="flex size-7 items-center justify-center rounded-sm border border-primary/60 text-accent hover:bg-primary hover:text-primary-foreground"
                  >
                    <Icon />
                  </a>
                </li>
              ))}
            </ul>
            <h2 className="mt-2 text-[13px] font-bold">Carteiras compatíveis</h2>
            <p className="w-fit rounded-sm bg-surface-3 px-2 py-1 text-[10px] font-semibold tracking-wide text-accent">
              METAMASK · WALLETCONNECT · COINBASE
            </p>
          </div>
        </div>
        <p className="py-6 text-center text-[12px] text-muted">© 2026 Kurio. Propriedade digital para todos.</p>
        {import.meta.env.VITE_ENABLE_MOCKS !== 'false' && (
          <p className="pb-6 text-center md:hidden">
            <button type="button" className="text-[12px] text-accent underline" onClick={() => window.dispatchEvent(new Event('kurio:open-scenarios'))}>
              Cenários simulados (demonstração)
            </button>
          </p>
        )}
      </div>
    </footer>
  )
}
