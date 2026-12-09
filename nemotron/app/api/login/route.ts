import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { login } from '@/lib/auth'

export async function POST(req: Request) {
  try {
    const { email, password, role } = await req.json()
    if (!email || !password || !role) {
      return NextResponse.json({ error: 'Missing fields' }, { status: 400 })
    }
    const user = await login(email, password)
    if (!user || user.role !== role) {
      return NextResponse.json({ error: 'Invalid email, password or role' }, { status: 401 })
    }
    return NextResponse.json({ ok: true, role: user.role })
  } catch {
    return NextResponse.json({ error: 'Login failed' }, { status: 400 })
  }
}
