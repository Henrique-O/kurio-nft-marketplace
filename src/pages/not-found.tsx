import { Link } from '@tanstack/react-router'
import { useEffect } from 'react'
import { Button } from '@/components/ui/button'

export function NotFoundPage({ title = 'Página não encontrada', description = 'O endereço acessado não existe ou foi removido.' }: { title?: string; description?: string }) {
  useEffect(() => {
    document.title = `${title} — Kurio`
  }, [title])
  return (
    <section className="container-page flex flex-col items-center gap-4 py-24 text-center" aria-labelledby="nf-title">
      <p className="text-[48px] font-bold text-accent" aria-hidden>
        404
      </p>
      <h1 id="nf-title" className="text-[20px] font-bold">
        {title}
      </h1>
      <p className="max-w-md text-[13px] text-muted">{description}</p>
      <Button asChild>
        <Link to="/">Voltar ao início</Link>
      </Button>
    </section>
  )
}
