import { NextResponse } from 'next/server'
import { getOrder } from '@/lib/store'
import { requireRole } from '@/lib/auth'
import { customsPDF } from '@/lib/pdf'

export async function GET(
  req: Request,
  { params }: { params: Promise<{ orderNumber: string }> }
) {
  const user = await requireRole(['admin', 'customer'])
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { orderNumber } = await params
  const order = getOrder(orderNumber)
  if (!order) return NextResponse.json({ error: 'Order not found' }, { status: 404 })
  if (user.role === 'customer' && order.customerId !== user.id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const buffer = customsPDF(order)

  return new Response(buffer, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="customs-${order.orderNumber}.pdf"`,
    },
  })
}
