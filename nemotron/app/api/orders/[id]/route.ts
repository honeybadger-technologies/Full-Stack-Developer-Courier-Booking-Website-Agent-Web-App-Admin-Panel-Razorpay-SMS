import { NextResponse } from 'next/server'
import { getOrder } from '@/lib/store'
import { requireRole } from '@/lib/auth'
import { Role } from '@/lib/store'

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await requireRole(['customer', 'agent', 'admin'])
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const order = getOrder(id)
  if (!order) return NextResponse.json({ error: 'Order not found' }, { status: 404 })
  if (user.role === 'customer' && order.customerId !== user.id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  return NextResponse.json(order)
}
