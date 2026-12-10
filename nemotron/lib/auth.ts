import { getUserByEmail, verifyPassword, getUser, type Role, type User } from './store'
import { cookies } from 'next/headers'
import { signSession, readSession, SESSION_COOKIE, SESSION_TTL_MS } from './session'

export type { Role }

type SessionPayload = { userId: string; role: string; exp: number }

export async function createSession(userId: string, role: string): Promise<void> {
  const cookieStore = await cookies()
  const token = await signSession(userId, role)
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_TTL_MS / 1000,
  })
}

export async function destroySession(): Promise<void> {
  const cookieStore = await cookies()
  cookieStore.set(SESSION_COOKIE, '', { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 0 })
}

async function readSessionFromCookies(): Promise<SessionPayload | null> {
  const cookieStore = await cookies()
  const token = cookieStore.get(SESSION_COOKIE)?.value
  if (!token) return null
  return readSession(token)
}

export async function currentUserId(): Promise<string | null> {
  const payload = await readSessionFromCookies()
  return payload?.userId ?? null
}

export async function currentUser(): Promise<User | null> {
  const userId = await currentUserId()
  if (!userId) return null
  return getUser(userId) ?? null
}

export async function requireRole(allowed: Role[]) {
  const user = await currentUser()
  if (!user || !allowed.includes(user.role)) return null
  return user
}

export async function login(email: string, password: string): Promise<User | null> {
  const user = getUserByEmail(email)
  if (!user || !verifyPassword(password, user.passwordHash)) return null
  await createSession(user.id, user.role)
  return user
}
