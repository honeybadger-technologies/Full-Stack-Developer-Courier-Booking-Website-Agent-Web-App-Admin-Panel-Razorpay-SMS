import { NextResponse } from 'next/server'
import { getOrder, updateOrder, createPayment, recordNotification, listPayments } from '@/lib/store'
import { manualPaymentSchema } from '@/lib/validators'
import { requireRole } from '@/lib/auth'
import { Role } from '@/lib/store'
import { SMS_EVENTS } from '@/lib/notifications'

// Admin records a cash or bank-transfer payment against an order.
export async function POST(req: Request) {
  const user = await requireRole(['admin'])
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  try {
    const input = manualPaymentSchema.parse(await req.json())
    const order = getOrder(input.orderId)
    if (!order) return NextResponse.json({ error: 'Order not found' }, { status: 404 })
    createPayment({
      orderId: input.orderId,
      amount: input.amount,
      method: input.method,
      status: 'paid',
      reference: input.reference,
      recordedBy: user.id,
    })
    const totalPaid = listPayments(input.orderId).reduce((s, p) => s + p.amount, 0)
    const newStatus = totalPaid >= order.amount ? 'paid' : 'partially_paid'
    updateOrder(input.orderId, { paymentStatus: newStatus })
    recordNotification({ channel: 'sms', to: order.receiverPhone, event: SMS_EVENTS.booked, message: `Payment of ₹${input.amount} received for ${order.orderNumber}.`, status: 'sent' })
    return NextResponse.json({ ok: true, paymentStatus: newStatus })
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  }
}

export async function GET(req: Request) {
  const user = await requireRole(['admin'])
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { searchParams } = new URL(req.url)
  const orderId = searchParams.get('orderId') || undefined
  return NextResponse.json(listPayments(orderId))
}
