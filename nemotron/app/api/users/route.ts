import { NextResponse, NextRequest } from 'next/server'
import { listUsers } from '@/lib/store'
import { requireRole } from '@/lib/auth'

// Read-only list of user accounts (passwords are never returned).
export async function GET(req: NextRequest) {
  const user = await requireRole(['admin'])
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { searchParams } = new URL(req.url)
  const role = searchParams.get('role') || undefined
  const users = listUsers().filter((u) => !role || u.role === role)
  return NextResponse.json(users)
}
