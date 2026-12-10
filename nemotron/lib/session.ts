// Session cookie signing / verification.
//
// Uses Web Crypto (crypto.subtle) so it works in the Edge runtime that runs
// Next.js middleware, as well as in Node.js route handlers and server
// components. No Node-only modules (fs / path / crypto) are imported here,
// so this file is safe to import from middleware.ts.
//
// The cookie value is:  base64url(JSON payload) . base64url(HMAC-SHA256 signature)
//
// CB_SESSION_SECRET should be set in production. A clearly marked dev default
// is used when it is absent so the demo works out of the box.
export const SESSION_COOKIE = 'cb_session'
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000

const SECRET = process.env.CB_SESSION_SECRET || 'dev-session-secret-do-not-use-in-production'

export type SessionPayload = { userId: string; role: string; exp: number }

async function importKey(operations: KeyUsage[]) {
  return crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(SECRET),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    operations,
  )
}

export async function signSession(userId: string, role: string): Promise<string> {
  const payload: SessionPayload = { userId, role, exp: Date.now() + SESSION_TTL_MS }
  const payloadStr = JSON.stringify(payload)
  const key = await importKey(['sign'])
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payloadStr))
  return `${Buffer.from(payloadStr).toString('base64url')}.${Buffer.from(signature).toString('base64url')}`
}

export async function readSession(token: string): Promise<SessionPayload | null> {
  try {
    const [payloadB64, sigB64] = token.split('.')
    if (!payloadB64 || !sigB64) return null
    const payloadStr = Buffer.from(payloadB64, 'base64url').toString('utf8')
    const payload = JSON.parse(payloadStr) as SessionPayload
    if (!payload || !payload.userId || !payload.role || Date.now() > payload.exp) return null
    const key = await importKey(['verify'])
    const signature = Buffer.from(sigB64, 'base64url')
    const valid = await crypto.subtle.verify('HMAC', key, signature, new TextEncoder().encode(payloadStr))
    if (!valid) return null
    return payload
  } catch {
    return null
  }
}
