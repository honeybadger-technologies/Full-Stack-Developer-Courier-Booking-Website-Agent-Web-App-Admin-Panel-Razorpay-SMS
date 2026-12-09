import { createUser, getUserByEmail, verifyPassword, getUser } from './store'
import { cookies } from 'next/headers'

const SESSION_COOKIE = 'cb_session'
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000

function signSession(userId: string): string {
  const payload = { userId, exp: Date.now() + SESSION_TTL_MS }
  return Buffer.from(JSON.stringify(payload)).toString('base64url')
}

function readSession(): { userId: string; exp: number } | null {
  try {
    const cookieStore = cookies()
    const token = cookieStore.get(SESSION_COOKIE)?.value
    if (!token) return null
    const payload = JSON.parse(Buffer.from(token, 'base64url').toString('utf8'))
    if (!payload || !payload.userId || Date.now() > payload.exp) return null
    return payload
  } catch {
    return null
  }
}

export async function createSession(userId: string): Promise<void> {
  const cookieStore = cookies()
  cookieStore.set(SESSION_COOKIE, signSession(userId), {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_TTL_MS / 1000,
  })
}

export function destroySession(): void {
  const cookieStore = cookies()
  cookieStore.set(SESSION_COOKIE, '', { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 0 })
}

export function currentUserId(): string | null {
  return readSession()?.userId ?? null
}

export async function currentUser() {
  const userId = currentUserId()
  if (!userId) return null
  return getUser(userId)
}

export async function requireRole(allowed: Role[]) {
  const user = await currentUser()
  if (!user || !allowed.includes(user.role)) return null
  return user
}

export async function login(email: string, password: string) {
  const user = getUserByEmail(email)
  if (!user || !verifyPassword(password, user.passwordHash)) return null
  await createSession(user.id)
  return user
}
