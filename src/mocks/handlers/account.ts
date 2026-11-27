import { http, HttpResponse } from 'msw'
import type {
  ChangePasswordRequest,
  LoginRequest,
  Profile,
  RegisterRequest,
  SessionResponse,
  UpdateProfileRequest,
  Wallet,
  WalletInput,
  WalletsResponse,
} from '@/api/contracts'
import { uid } from '@/lib/utils'
import { getConfig } from '../config'
import {
  createSession,
  db,
  findUserByEmail,
  hashPassword,
  mergeCarts,
  ownerKey,
  persist,
  toPublicUser,
  type DbUser,
} from '../db'
import {
  API,
  authenticate,
  errorResponse,
  guestIdOf,
  isAddress,
  isEmail,
  isStrongPassword,
  isUsername,
  networkGate,
  readBody,
  required,
  validationError,
} from '../http'

function profileOf(user: DbUser): Profile {
  return {
    displayName: user.displayName,
    username: user.username,
    email: user.email,
    ensName: user.ensName,
    walletNickname: user.walletNickname,
    avatarUrl: user.avatarUrl,
  }
}

const NETWORKS = ['ethereum', 'polygon', 'solana']
const WALLET_TYPES = ['metamask', 'walletconnect', 'coinbase']

function validateWallet(body: Partial<WalletInput>) {
  const fields: Record<string, string> = {}
  if (!required(body.displayName)) fields.displayName = 'Informe o nome de exibição.'
  if (!required(body.nickname)) fields.nickname = 'Informe um apelido para a carteira.'
  if (!body.network || !NETWORKS.includes(body.network)) fields.network = 'Selecione uma rede.'
  if (!required(body.profileName)) fields.profileName = 'Informe o nome do perfil.'
  if (!isAddress(body.address)) fields.address = 'Endereço inválido. Use o formato 0x seguido de 40 caracteres hexadecimais.'
  if (!body.type || !WALLET_TYPES.includes(body.type)) fields.type = 'Selecione o tipo de carteira.'
  if (!required(body.referralCode)) fields.referralCode = 'Informe o código de indicação.'
  if (!isEmail(body.email)) fields.email = 'Informe um e-mail válido.'
  if (!required(body.ensName) || !/^[a-z0-9-]{2,40}$/i.test(String(body.ensName))) fields.ensName = 'Informe um nome ENS válido (letras, números e hífen).'
  return fields
}

export const accountHandlers = [
  http.post(`${API}/auth/register`, async ({ request }) => {
    const gate = await networkGate()
    if (gate) return gate
    const body = await readBody<RegisterRequest>(request)
    const fields: Record<string, string> = {}
    if (!isUsername(body.username)) fields.username = 'Use de 3 a 30 caracteres: letras, números, ponto, hífen ou sublinhado.'
    if (!isEmail(body.email)) fields.email = 'Informe um e-mail válido.'
    if (!isStrongPassword(body.password)) fields.password = 'A senha deve ter ao menos 8 caracteres, com letras e números.'
    if (Object.keys(fields).length) return validationError(fields)
    if (findUserByEmail(body.email!)) {
      return errorResponse(409, 'EMAIL_TAKEN', 'Já existe uma conta com este e-mail.', { fields: { email: 'Este e-mail já está cadastrado.' } })
    }
    if (db().users.some((u) => u.username.toLowerCase() === body.username!.trim().toLowerCase())) {
      return errorResponse(409, 'USERNAME_TAKEN', 'Este nome de usuário já está em uso.', { fields: { username: 'Nome de usuário indisponível.' } })
    }
    const id = uid('usr')
    const salt = uid('salt')
    const user: DbUser = {
      id,
      username: body.username!.trim(),
      email: body.email!.trim().toLowerCase(),
      displayName: body.username!.trim(),
      avatarUrl: null,
      ensName: '',
      walletNickname: '',
      salt,
      passwordHash: await hashPassword(body.password!, salt),
    }
    db().users.push(user)
    db().favorites[id] = []
    db().wallets[id] = { primary: null, secondary: null }
    const guest = guestIdOf(request)
    if (guest) mergeCarts(ownerKey(null, guest)!, ownerKey(id, null)!)
    const session = createSession(id)
    persist()
    return HttpResponse.json<SessionResponse>({ ...session, user: toPublicUser(user) }, { status: 201 })
  }),

  http.post(`${API}/auth/login`, async ({ request }) => {
    const gate = await networkGate()
    if (gate) return gate
    const body = await readBody<LoginRequest>(request)
    const fields: Record<string, string> = {}
    if (!isEmail(body.email)) fields.email = 'Informe um e-mail válido.'
    if (!required(body.password)) fields.password = 'Informe sua senha.'
    if (Object.keys(fields).length) return validationError(fields)
    const user = findUserByEmail(body.email!)
    if (!user || (await hashPassword(body.password!, user.salt)) !== user.passwordHash) {
      return errorResponse(401, 'INVALID_CREDENTIALS', 'E-mail ou senha incorretos.')
    }
    const guest = guestIdOf(request)
    if (guest) mergeCarts(ownerKey(null, guest)!, ownerKey(user.id, null)!)
    const session = createSession(user.id)
    return HttpResponse.json<SessionResponse>({ ...session, user: toPublicUser(user) })
  }),

  http.get(`${API}/auth/session`, async ({ request }) => {
    const gate = await networkGate()
    if (gate) return gate
    const auth = authenticate(request)
    if ('response' in auth) return auth.response
    const session = db().sessions[auth.token]
    return HttpResponse.json({ user: toPublicUser(auth.user), expiresAt: new Date(session.expiresAt).toISOString() })
  }),

  http.post(`${API}/auth/logout`, async ({ request }) => {
    const gate = await networkGate()
    if (gate) return gate
    const header = request.headers.get('authorization') ?? ''
    delete db().sessions[header.replace('Bearer ', '')]
    persist()
    return new HttpResponse(null, { status: 204 })
  }),

  // ------------------------------------------------------------------ perfil
  http.get(`${API}/profile`, async ({ request }) => {
    const gate = await networkGate()
    if (gate) return gate
    const auth = authenticate(request)
    if ('response' in auth) return auth.response
    return HttpResponse.json(profileOf(auth.user))
  }),

  http.patch(`${API}/profile`, async ({ request }) => {
    const gate = await networkGate()
    if (gate) return gate
    const auth = authenticate(request)
    if ('response' in auth) return auth.response
    const body = await readBody<UpdateProfileRequest>(request)
    const fields: Record<string, string> = {}
    if (!required(body.displayName)) fields.displayName = 'Informe o nome de exibição.'
    if (!isUsername(body.username)) fields.username = 'Use de 3 a 30 caracteres: letras, números, ponto, hífen ou sublinhado.'
    if (!isEmail(body.email)) fields.email = 'Informe um e-mail válido.'
    if (!required(body.ensName) || !/^[a-z0-9-]{2,40}$/i.test(String(body.ensName))) fields.ensName = 'Informe um nome ENS válido (letras, números e hífen).'
    if (!required(body.walletNickname)) fields.walletNickname = 'Informe o apelido da carteira.'
    if (Object.keys(fields).length) return validationError(fields)
    const other = db().users.find((u) => u.id !== auth.user.id && u.email.toLowerCase() === body.email!.trim().toLowerCase())
    if (other) return errorResponse(409, 'EMAIL_TAKEN', 'Este e-mail pertence a outra conta.', { fields: { email: 'Este e-mail já está cadastrado.' } })
    const otherName = db().users.find((u) => u.id !== auth.user.id && u.username.toLowerCase() === body.username!.trim().toLowerCase())
    if (otherName) return errorResponse(409, 'USERNAME_TAKEN', 'Nome de usuário indisponível.', { fields: { username: 'Nome de usuário indisponível.' } })
    Object.assign(auth.user, {
      displayName: body.displayName!.trim(),
      username: body.username!.trim(),
      email: body.email!.trim().toLowerCase(),
      ensName: body.ensName!.trim(),
      walletNickname: body.walletNickname!.trim(),
    })
    persist()
    return HttpResponse.json(profileOf(auth.user))
  }),

  http.post(`${API}/profile/avatar`, async ({ request }) => {
    const gate = await networkGate()
    if (gate) return gate
    const auth = authenticate(request)
    if ('response' in auth) return auth.response
    const body = await readBody<{ dataUrl: string }>(request)
    const dataUrl = body.dataUrl ?? ''
    if (!/^data:image\/(png|jpeg|webp);base64,/.test(dataUrl)) {
      return validationError({ avatar: 'Envie uma imagem PNG, JPG ou WebP.' })
    }
    if (dataUrl.length > 400_000) return validationError({ avatar: 'A imagem deve ter no máximo 300 KB.' })
    auth.user.avatarUrl = dataUrl
    persist()
    return HttpResponse.json(profileOf(auth.user))
  }),

  http.delete(`${API}/profile/avatar`, async ({ request }) => {
    const gate = await networkGate()
    if (gate) return gate
    const auth = authenticate(request)
    if ('response' in auth) return auth.response
    auth.user.avatarUrl = null
    persist()
    return HttpResponse.json(profileOf(auth.user))
  }),

  http.post(`${API}/profile/password`, async ({ request }) => {
    const gate = await networkGate()
    if (gate) return gate
    const auth = authenticate(request)
    if ('response' in auth) return auth.response
    const body = await readBody<ChangePasswordRequest>(request)
    if (!required(body.currentPassword)) return validationError({ currentPassword: 'Informe a senha atual.' })
    if ((await hashPassword(body.currentPassword!, auth.user.salt)) !== auth.user.passwordHash) {
      return validationError({ currentPassword: 'Senha atual incorreta.' })
    }
    if (!isStrongPassword(body.newPassword)) return validationError({ newPassword: 'A nova senha deve ter ao menos 8 caracteres, com letras e números.' })
    if (body.newPassword === body.currentPassword) return validationError({ newPassword: 'A nova senha deve ser diferente da atual.' })
    auth.user.salt = uid('salt')
    auth.user.passwordHash = await hashPassword(body.newPassword!, auth.user.salt)
    persist()
    return new HttpResponse(null, { status: 204 })
  }),

  // --------------------------------------------------------------- carteiras
  http.get(`${API}/wallets`, async ({ request }) => {
    const gate = await networkGate()
    if (gate) return gate
    const auth = authenticate(request)
    if ('response' in auth) return auth.response
    return HttpResponse.json<WalletsResponse>(db().wallets[auth.user.id] ?? { primary: null, secondary: null })
  }),

  http.put(`${API}/wallets/:slot`, async ({ request, params }) => {
    const gate = await networkGate()
    if (gate) return gate
    const auth = authenticate(request)
    if ('response' in auth) return auth.response
    const slot = params.slot as 'primary' | 'secondary'
    if (slot !== 'primary' && slot !== 'secondary') return errorResponse(404, 'NOT_FOUND', 'Carteira inexistente.')
    const body = await readBody<WalletInput>(request)
    const fields = validateWallet(body)
    if (Object.keys(fields).length) return validationError(fields)
    const store = (db().wallets[auth.user.id] ??= { primary: null, secondary: null })
    if (slot === 'secondary' && !store.primary) {
      return errorResponse(409, 'VALIDATION_ERROR', 'Cadastre a carteira principal antes da secundária.')
    }
    const other = slot === 'primary' ? store.secondary : store.primary
    if (other && other.address.toLowerCase() === body.address!.trim().toLowerCase() && other.network === body.network) {
      return validationError({ address: 'Este endereço já está cadastrado na outra carteira para a mesma rede.' })
    }
    const existing = store[slot]
    const wallet: Wallet = {
      id: existing?.id ?? uid('wal'),
      slot,
      connected: existing?.connected ?? false,
      displayName: body.displayName!.trim(),
      nickname: body.nickname!.trim(),
      network: body.network!,
      profileName: body.profileName!.trim(),
      address: body.address!.trim(),
      ensOrSecondary: (body.ensOrSecondary ?? '').trim(),
      type: body.type!,
      referralCode: body.referralCode!.trim(),
      email: body.email!.trim(),
      ensName: body.ensName!.trim(),
    }
    store[slot] = wallet
    persist()
    return HttpResponse.json(wallet)
  }),

  http.post(`${API}/wallets/:id/connect`, async ({ request, params }) => {
    const gate = await networkGate(600)
    if (gate) return gate
    const auth = authenticate(request)
    if ('response' in auth) return auth.response
    const store = db().wallets[auth.user.id]
    const wallet = [store?.primary, store?.secondary].find((w) => w?.id === params.id)
    if (!wallet) return errorResponse(404, 'NOT_FOUND', 'Carteira inexistente.')
    if (getConfig().walletReject) return errorResponse(409, 'WALLET_REJECTED', 'A conexão foi recusada na carteira.')
    wallet.connected = true
    persist()
    return HttpResponse.json(wallet)
  }),

  http.post(`${API}/wallets/:id/disconnect`, async ({ request, params }) => {
    const gate = await networkGate()
    if (gate) return gate
    const auth = authenticate(request)
    if ('response' in auth) return auth.response
    const store = db().wallets[auth.user.id]
    const wallet = [store?.primary, store?.secondary].find((w) => w?.id === params.id)
    if (!wallet) return errorResponse(404, 'NOT_FOUND', 'Carteira inexistente.')
    wallet.connected = false
    persist()
    return HttpResponse.json(wallet)
  }),
]
