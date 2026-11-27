import { getRouteApi, Link, useNavigate } from '@tanstack/react-router'
import { EyeIcon, EyeOffIcon } from 'lucide-react'
import { Dialog as DialogPrimitive } from 'radix-ui'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { isApiError } from '@/api/client'
import { errorMessage, useLogin, useRegister } from '@/api/queries'
import { FacebookIcon, GoogleIcon } from '@/components/brand-icons'
import { FormField } from '@/components/form-field'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { outOfScope } from '@/lib/out-of-scope'
import { useSession } from '@/lib/session'
import { cn } from '@/lib/utils'
import { HomeContent } from './home'

const loginRoute = getRouteApi('/entrar')
const registerRoute = getRouteApi('/cadastro')

type Mode = 'login' | 'register'

export function LoginPage() {
  const search = loginRoute.useSearch()
  return <AuthScreen mode="login" redirect={search.redirect} reason={search.reason} />
}

export function RegisterPage() {
  const search = registerRoute.useSearch()
  return <AuthScreen mode="register" redirect={search.redirect} reason={search.reason} />
}

function AuthScreen({ mode, redirect, reason }: { mode: Mode; redirect?: string; reason?: 'expired' | 'checkout' }) {
  const navigate = useNavigate()
  const session = useSession()
  const done = useRef(false)

  useEffect(() => {
    document.title = `${mode === 'login' ? 'Entrar' : 'Criar conta'} — Kurio`
  }, [mode])

  // Já autenticado ao abrir a tela: segue para o destino.
  useEffect(() => {
    if (session && !done.current) void navigate({ to: redirect ?? '/', replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const close = () => void navigate({ to: redirect && !redirect.startsWith('/pagamento') && !redirect.startsWith('/perfil') && !redirect.startsWith('/pedido') ? redirect : '/' })

  return (
    <>
      {/* Fundo: a home, inerte enquanto o diálogo está aberto (como no Figma). */}
      <div inert aria-hidden className="hidden md:block">
        <HomeContent search={{}} />
      </div>
      <DialogPrimitive.Root open onOpenChange={(open) => !open && close()}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/70 max-md:bg-background" />
          <DialogPrimitive.Content
            className={cn(
              'fixed z-50 overflow-y-auto bg-surface text-foreground',
              'inset-0 px-5 pb-10 pt-12',
              'md:inset-auto md:left-1/2 md:top-1/2 md:max-h-[calc(100dvh-32px)] md:w-full md:max-w-[400px] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-lg md:border md:border-border md:p-6 md:shadow-2xl',
            )}
          >
            <p className="mb-10 text-center text-[22px] font-bold tracking-[0.25em] md:hidden">KURIO</p>
            <DialogPrimitive.Close className="absolute right-3 top-3 rounded-sm p-1 text-muted hover:text-foreground" aria-label="Fechar">
              ✕
            </DialogPrimitive.Close>
            <nav aria-label="Acesso" className="mb-3 flex items-center justify-center gap-2 text-[15px] font-bold">
              <Link to="/entrar" search={{ redirect, reason }} replace className={mode === 'login' ? 'text-accent' : 'text-foreground/80 hover:text-foreground'} aria-current={mode === 'login' ? 'page' : undefined}>
                Entrar
              </Link>
              <span aria-hidden className="text-border-strong">
                |
              </span>
              <Link to="/cadastro" search={{ redirect, reason }} replace className={mode === 'register' ? 'text-accent' : 'text-foreground/80 hover:text-foreground'} aria-current={mode === 'register' ? 'page' : undefined}>
                Criar conta
              </Link>
            </nav>
            <DialogPrimitive.Title className="sr-only">{mode === 'login' ? 'Entrar' : 'Criar perfil de colecionador'}</DialogPrimitive.Title>
            <DialogPrimitive.Description className="mb-5 text-center text-[12px] text-muted">
              {reason === 'expired'
                ? 'Sua sessão expirou. Entre novamente para continuar de onde parou.'
                : reason === 'checkout'
                  ? 'Entre ou crie sua conta para finalizar a compra. Seus itens serão mantidos.'
                  : mode === 'login'
                    ? 'Entre para gerenciar sua carteira, coleção e perfil de criador.'
                    : 'Crie seu perfil de colecionador e conecte uma carteira para colecionar.'}
            </DialogPrimitive.Description>
            {mode === 'login' ? (
              <LoginForm onDone={(to) => { done.current = true; void navigate({ to: to ?? redirect ?? '/', replace: true }) }} />
            ) : (
              <RegisterForm onDone={() => { done.current = true; void navigate({ to: redirect ?? '/perfil', replace: true }) }} />
            )}
            <SocialLogin />
            <p className="mt-6 text-center text-[12px] text-muted">
              {mode === 'login' ? (
                <>
                  Novo na Kurio?{' '}
                  <Link to="/cadastro" search={{ redirect, reason }} replace className="text-accent hover:underline">
                    Crie uma conta
                  </Link>
                </>
              ) : (
                <>
                  Já tem uma conta?{' '}
                  <Link to="/entrar" search={{ redirect, reason }} replace className="text-accent hover:underline">
                    Entre
                  </Link>
                </>
              )}
            </p>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </>
  )
}

function PasswordInput(props: React.ComponentProps<'input'>) {
  const [show, setShow] = useState(false)
  return (
    <div className="relative">
      <Input {...props} type={show ? 'text' : 'password'} className="pr-10" />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-sm p-1 text-muted hover:text-foreground"
        aria-label={show ? 'Ocultar senha' : 'Mostrar senha'}
        aria-pressed={show}
      >
        {show ? <EyeOffIcon className="size-4" /> : <EyeIcon className="size-4" />}
      </button>
    </div>
  )
}
export { PasswordInput }

function LoginForm({ onDone }: { onDone: (to?: string) => void }) {
  const login = useLogin()
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    const email = String(data.get('email') ?? '').trim()
    const password = String(data.get('password') ?? '')
    const next: Record<string, string> = {}
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) next.email = 'Informe um e-mail válido.'
    if (!password) next.password = 'Informe sua senha.'
    setErrors(next)
    setFormError(null)
    if (Object.keys(next).length) {
      const form = e.currentTarget
      requestAnimationFrame(() => (form.querySelector('[aria-invalid="true"]') as HTMLElement | null)?.focus())
      return
    }
    login.mutate(
      { email, password },
      {
        onSuccess: (res) => {
          toast.success(`Bem-vindo(a), ${res.user.displayName}!`)
          onDone()
        },
        onError: (err) => {
          if (isApiError(err) && Object.keys(err.fields).length) setErrors(err.fields)
          setFormError(errorMessage(err))
        },
      },
    )
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3" aria-describedby={formError ? 'login-error' : undefined}>
      <FormField label="E-mail" error={errors.email}>
        <Input name="email" type="email" autoComplete="email" placeholder="contato@email.com" />
      </FormField>
      <FormField label="Senha" error={errors.password}>
        <PasswordInput name="password" autoComplete="current-password" placeholder="••••••••" />
      </FormField>
      <button type="button" onClick={() => outOfScope('A recuperação de senha')} className="self-end text-[11px] text-accent hover:underline">
        Esqueceu a senha?
      </button>
      {formError && (
        <p id="login-error" role="alert" className="rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-[12px] text-danger">
          {formError}
        </p>
      )}
      <Button type="submit" disabled={login.isPending} className="mt-1">
        {login.isPending ? 'Entrando…' : 'Entrar'}
      </Button>
    </form>
  )
}

function RegisterForm({ onDone }: { onDone: () => void }) {
  const register = useRegister()
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    const username = String(data.get('username') ?? '').trim()
    const email = String(data.get('email') ?? '').trim()
    const password = String(data.get('password') ?? '')
    const confirm = String(data.get('confirm') ?? '')
    const next: Record<string, string> = {}
    if (!/^[a-z0-9._-]{3,30}$/i.test(username)) next.username = 'Use de 3 a 30 caracteres: letras, números, ponto, hífen ou sublinhado.'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) next.email = 'Informe um e-mail válido.'
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) next.password = 'A senha deve ter ao menos 8 caracteres, com letras e números.'
    if (confirm !== password) next.confirm = 'As senhas não conferem.'
    setErrors(next)
    setFormError(null)
    if (Object.keys(next).length) {
      const form = e.currentTarget
      requestAnimationFrame(() => (form.querySelector('[aria-invalid="true"]') as HTMLElement | null)?.focus())
      return
    }
    register.mutate(
      { username, email, password },
      {
        onSuccess: (res) => {
          toast.success(`Conta criada! Bem-vindo(a), ${res.user.displayName}.`)
          onDone()
        },
        onError: (err) => {
          if (isApiError(err) && Object.keys(err.fields).length) setErrors(err.fields)
          setFormError(errorMessage(err))
        },
      },
    )
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3">
      <FormField label="Nome de usuário" error={errors.username}>
        <Input name="username" autoComplete="username" placeholder="Nome de usuário" />
      </FormField>
      <FormField label="E-mail" error={errors.email}>
        <Input name="email" type="email" autoComplete="email" placeholder="Digite seu e-mail" />
      </FormField>
      <FormField label="Senha" error={errors.password} hint="Mínimo de 8 caracteres, com letras e números.">
        <PasswordInput name="password" autoComplete="new-password" placeholder="Senha" />
      </FormField>
      <FormField label="Confirmar senha" error={errors.confirm}>
        <PasswordInput name="confirm" autoComplete="new-password" placeholder="Confirmar senha" />
      </FormField>
      {formError && (
        <p role="alert" className="rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-[12px] text-danger">
          {formError}
        </p>
      )}
      <Button type="submit" disabled={register.isPending} className="mt-1">
        {register.isPending ? 'Criando…' : 'Criar conta'}
      </Button>
    </form>
  )
}

function SocialLogin() {
  return (
    <div className="mt-5 flex flex-col gap-2">
      <p className="text-center text-[11px] text-muted">Ou continue com</p>
      <Button type="button" variant="secondary" size="sm" onClick={() => outOfScope('O login com Google')}>
        <GoogleIcon /> Continuar com Google
      </Button>
      <Button type="button" variant="secondary" size="sm" onClick={() => outOfScope('O login com Facebook')}>
        <FacebookIcon className="text-[#4a7bd6]" /> Continuar com Facebook
      </Button>
    </div>
  )
}
