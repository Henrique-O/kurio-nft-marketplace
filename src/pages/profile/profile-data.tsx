import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { toast } from 'sonner'
import { isApiError } from '@/api/client'
import type { Profile } from '@/api/contracts'
import { errorMessage, useChangePassword, useProfile, useRemoveAvatar, useUpdateProfile, useUploadAvatar } from '@/api/queries'
import { Avatar } from '@/components/avatar'
import { FormField } from '@/components/form-field'
import { ErrorState } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { EMAIL_RE, ENS_RE, EnsInput } from '@/features/wallets/selects'
import { PasswordInput } from '../auth'

export function ProfileDataPage() {
  const profile = useProfile()
  useEffect(() => {
    document.title = 'Perfil do colecionador — Kurio'
  }, [])
  return (
    <div className="flex flex-col gap-10">
      <section aria-labelledby="profile-title">
        <h1 id="profile-title" className="mb-4 text-[14px] font-bold">
          Perfil do colecionador
        </h1>
        {profile.isError ? (
          <ErrorState error={profile.error} onRetry={() => profile.refetch()} />
        ) : profile.data ? (
          <ProfileForm profile={profile.data} />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2" aria-busy="true">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-16" />
            ))}
          </div>
        )}
      </section>
      <PasswordForm />
    </div>
  )
}

function ProfileForm({ profile }: { profile: Profile }) {
  const update = useUpdateProfile()
  const upload = useUploadAvatar()
  const removeAvatar = useRemoveAvatar()
  const fileRef = useRef<HTMLInputElement>(null)
  const [form, setForm] = useState({
    displayName: profile.displayName,
    username: profile.username,
    email: profile.email,
    ensName: profile.ensName,
    walletNickname: profile.walletNickname,
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }))

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    const v: Record<string, string> = {}
    if (!form.displayName.trim()) v.displayName = 'Informe o nome de exibição.'
    if (!/^[a-z0-9._-]{3,30}$/i.test(form.username.trim())) v.username = 'Use de 3 a 30 caracteres: letras, números, ponto, hífen ou sublinhado.'
    if (!EMAIL_RE.test(form.email.trim())) v.email = 'Informe um e-mail válido.'
    if (!ENS_RE.test(form.ensName.trim())) v.ensName = 'Informe um nome ENS válido (letras, números e hífen).'
    if (!form.walletNickname.trim()) v.walletNickname = 'Informe o apelido da carteira.'
    setErrors(v)
    if (Object.keys(v).length) {
      requestAnimationFrame(() => (document.querySelector('[aria-invalid="true"]') as HTMLElement | null)?.focus())
      return
    }
    update.mutate(form, {
      onError: (err) => {
        if (isApiError(err)) setErrors(err.fields)
        toast.error('Não foi possível salvar o perfil', { description: errorMessage(err) })
      },
    })
  }

  const onFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setErrors((x) => ({ ...x, avatar: 'Envie uma imagem PNG, JPG ou WebP.' }))
      return
    }
    // Redimensiona no cliente para um avatar leve (simulação de upload).
    const img = new Image()
    img.onload = () => {
      const size = 160
      const canvas = document.createElement('canvas')
      canvas.width = size
      canvas.height = size
      const ctx = canvas.getContext('2d')!
      const s = Math.min(img.width, img.height)
      ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size)
      URL.revokeObjectURL(img.src)
      setErrors(({ avatar: _a, ...rest }) => rest)
      upload.mutate(canvas.toDataURL('image/webp', 0.85), {
        onError: (err) => setErrors((x) => ({ ...x, avatar: isApiError(err) ? (err.fields.avatar ?? err.message) : errorMessage(err) })),
      })
    }
    img.onerror = () => setErrors((x) => ({ ...x, avatar: 'Não foi possível ler a imagem.' }))
    img.src = URL.createObjectURL(file)
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4 sm:grid-cols-2">
      <FormField label="Nome de exibição" required error={errors.displayName}>
        <Input value={form.displayName} onChange={(e) => set('displayName')(e.target.value)} autoComplete="name" />
      </FormField>
      <FormField label="Nome de usuário" required error={errors.username}>
        <Input value={form.username} onChange={(e) => set('username')(e.target.value)} autoComplete="username" />
      </FormField>
      <FormField label="E-mail" required error={errors.email}>
        <Input type="email" value={form.email} onChange={(e) => set('email')(e.target.value)} autoComplete="email" />
      </FormField>
      <FormField label="Nome ENS" required error={errors.ensName}>
        <EnsInput value={form.ensName} onChange={set('ensName')} />
      </FormField>
      <FormField label="Apelido da carteira" required error={errors.walletNickname}>
        <Input value={form.walletNickname} onChange={(e) => set('walletNickname')(e.target.value)} />
      </FormField>
      <div className="flex flex-col gap-1.5">
        <span className="text-[12px] font-medium" id="avatar-label">
          Avatar
        </span>
        <div className="flex items-center gap-3" role="group" aria-labelledby="avatar-label" aria-describedby={errors.avatar ? 'avatar-error' : undefined}>
          <Avatar name={form.displayName} src={profile.avatarUrl} size={40} />
          <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={onFile} aria-label="Escolher imagem de avatar" tabIndex={-1} />
          <Button type="button" size="sm" variant="outline" onClick={() => fileRef.current?.click()} disabled={upload.isPending}>
            {upload.isPending ? 'Enviando…' : 'Alterar'}
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => removeAvatar.mutate()} disabled={!profile.avatarUrl || removeAvatar.isPending}>
            Remover
          </Button>
        </div>
        {errors.avatar && (
          <p id="avatar-error" role="alert" className="text-[11px] text-danger">
            {errors.avatar}
          </p>
        )}
      </div>
      <div className="sm:col-span-2">
        <Button type="submit" disabled={update.isPending}>
          {update.isPending ? 'Salvando…' : 'Salvar perfil'}
        </Button>
      </div>
    </form>
  )
}

function PasswordForm() {
  const change = useChangePassword()
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [key, setKey] = useState(0)

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    const currentPassword = String(data.get('currentPassword') ?? '')
    const newPassword = String(data.get('newPassword') ?? '')
    const confirm = String(data.get('confirm') ?? '')
    const v: Record<string, string> = {}
    if (!currentPassword) v.currentPassword = 'Informe a senha atual.'
    if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) v.newPassword = 'A nova senha deve ter ao menos 8 caracteres, com letras e números.'
    if (confirm !== newPassword) v.confirm = 'As senhas não conferem.'
    setErrors(v)
    if (Object.keys(v).length) return
    change.mutate(
      { currentPassword, newPassword },
      {
        onSuccess: () => setKey((k) => k + 1),
        onError: (err) => {
          if (isApiError(err)) setErrors(err.fields)
          toast.error('Não foi possível alterar a senha', { description: errorMessage(err) })
        },
      },
    )
  }

  return (
    <section aria-labelledby="password-title">
      <h2 id="password-title" className="mb-4 text-[14px] font-bold">
        Alterar senha
      </h2>
      <form key={key} onSubmit={onSubmit} noValidate className="flex max-w-sm flex-col gap-4">
        <FormField label="Senha atual" error={errors.currentPassword}>
          <PasswordInput name="currentPassword" autoComplete="current-password" />
        </FormField>
        <FormField label="Nova senha" error={errors.newPassword} hint="Mínimo de 8 caracteres, com letras e números.">
          <PasswordInput name="newPassword" autoComplete="new-password" />
        </FormField>
        <FormField label="Confirmar nova senha" error={errors.confirm}>
          <PasswordInput name="confirm" autoComplete="new-password" />
        </FormField>
        <div>
          <Button type="submit" disabled={change.isPending}>
            {change.isPending ? 'Salvando…' : 'Salvar'}
          </Button>
        </div>
      </form>
    </section>
  )
}
