import { NextResponse } from 'next/server'
import { listNotifications } from '@/lib/store'
import { requireRole } from '@/lib/auth'
import { Role } from '@/lib/store'

export async function GET() {
  const user = await requireRole(['admin'])
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  return NextResponse.json(listNotifications(200))
}
