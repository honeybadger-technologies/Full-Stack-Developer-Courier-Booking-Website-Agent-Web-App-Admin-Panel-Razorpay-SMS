import { NextResponse } from 'next/server'
import { getUser } from '@/lib/store'

export function middleware(request: Request) {
  const url = new URL(request.url)
  const { pathname } = url
  const token = request.cookies.get('cb_session')?.value
  let user: { id: string; role: string } | null = null
  if (token) {
    try {
      const payload = JSON.parse(Buffer.from(token, 'base64url').toString('utf8'))
      if (payload?.userId) user = getUser(payload.userId) ?? null
    } catch {}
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
