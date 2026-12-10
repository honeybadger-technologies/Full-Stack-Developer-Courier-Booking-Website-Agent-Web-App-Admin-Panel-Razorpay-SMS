import { NextResponse, NextRequest } from 'next/server'
import { readSession, SESSION_COOKIE } from './lib/session'

// Sign-in pages and the sign-in API stay outside route protection.
const OPEN_PATHS = ['/login', '/api/login']
const OPEN_PREFIXES = ['/admin/login', '/agent/login']

export async function middleware(request: NextRequest) {
  const url = new URL(request.url)
  const { pathname } = url

  // Leave the sign-in pages, the sign-in API, and fully public API routes
  // (price quotes, public tracking, logout) unprotected.
  if (
    OPEN_PATHS.includes(pathname) ||
    OPEN_PREFIXES.some((prefix) => pathname.startsWith(prefix)) ||
    pathname === '/api/prices' ||
    pathname === '/api/countries' ||
    pathname === '/api/logout' ||
    pathname.startsWith('/api/track/')
  ) {
    return NextResponse.next()
  }

  // Validate the signed session cookie. The payload carries userId + role, so
  // the middleware can enforce roles without importing the Node-only store.
  let user: { userId: string; role: string } | null = null
  const token = request.cookies.get(SESSION_COOKIE)?.value
  if (token) {
    const payload = await readSession(token)
    if (payload) user = { userId: payload.userId, role: payload.role }
  }

  const requireAuth = () => {
    if (!user) return NextResponse.redirect(new URL('/login', request.url))
    return null
  }

  const requireRole = (role: string) => {
    if (!user || user.role !== role) {
      return NextResponse.redirect(new URL(`/login?role=${role}`, request.url))
    }
    return null
  }

  if (pathname.startsWith('/admin')) {
    const r = requireRole('admin')
    if (r) return r
  }
  if (pathname.startsWith('/agent')) {
    const r = requireRole('agent')
    if (r) return r
  }
  if (
    pathname === '/account' ||
    pathname.startsWith('/book') ||
    pathname.startsWith('/pay') ||
    pathname.startsWith('/pickup-schedule')
  ) {
    const r = requireRole('customer')
    if (r) return r
  }
  // API routes: any authenticated session; handlers enforce specific roles.
  if (pathname.startsWith('/api/')) {
    return requireAuth()
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    '/admin/:path*',
    '/agent/:path*',
    '/account',
    '/book',
    '/pickup-schedule',
    '/pay/:path*',
    '/api/:path*',
  ],
}
