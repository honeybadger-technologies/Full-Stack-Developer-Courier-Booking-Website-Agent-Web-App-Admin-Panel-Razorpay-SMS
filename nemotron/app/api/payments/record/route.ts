import { NextResponse } from 'next/server'
import { getOrder, updateOrder, createPayment, listPayments, recordNotification } from '@/lib/store'
import { requireRole } from '@/lib/auth'
import { SMS_EVENTS } from '@/lib/notifications'

// Admin records a cash or bank-transfer payment against an order. A single call
// may pay one order (orderId) or a whole batch (orderIds) with one shared
// reference, so a bulk-booked batch can be cleared in one mock Razorpay-style
// payment. Every payment is reconciled against its order's amount due.
export async function POST(req: Request) {
  const user = await requireRole(['admin'])
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  try {
    const body = await req.json()
    const orderIds: string[] | undefined = Array.isArray(body.orderIds)
      ? body.orderIds
      : body.orderId
        ? [body.orderId]
        : undefined
    if (!orderIds || orderIds.length === 0) {
      return NextResponse.json({ error: 'Order id required' }, { status: 400 })
    }
    const method = body.method
    const reference = body.reference
    if (!method || !reference) {
      return NextResponse.json({ error: 'Method and reference are required' }, { status: 400 })
    }
    const results: { orderId: string; orderNumber: string; amount: number; paid: boolean }[] = []

    for (const orderId of orderIds) {
      const order = getOrder(orderId)
      if (!order) return NextResponse.json({ error: `Order not found: ${orderId}` }, { status: 404 })
      // Every payment is stored against the order id (one key everywhere), so
      // admin reconciliation matches it regardless of what the caller sent.
      const resolvedId = order.id
      // Amount due for this order: an outstanding balance takes precedence, else
      // the full order amount when it is not yet paid.
      const due = (order.balanceDue ?? 0) > 0 ? order.balanceDue! : order.amount
      if (due <= 0) {
        results.push({ orderId: resolvedId, orderNumber: order.orderNumber, amount: 0, paid: false })
        continue
      }
      // A batch pays each order's full amount due; a single order pays the
      // amount given in the request (defaulting to the full due).
      const amount = orderIds.length > 1 ? due : (Number(body.amount) || due)
      createPayment({
        orderId: resolvedId,
        amount,
        method,
        status: 'paid',
        reference,
        recordedBy: user.id,
      })
      const totalPaid = listPayments(resolvedId).reduce((s, p) => s + p.amount, 0)
      const newStatus = totalPaid >= order.amount ? 'paid' : 'partially_paid'
      updateOrder(resolvedId, { paymentStatus: newStatus, balanceDue: undefined, creditDue: undefined })
      recordNotification({
        channel: 'sms', to: order.receiverPhone, event: SMS_EVENTS.booked,
        message: `Payment of ₹${amount} received for ${order.orderNumber}.`, status: 'sent',
      })
      results.push({ orderId, orderNumber: order.orderNumber, amount, paid: true })
    }

    return NextResponse.json({ ok: true, payments: results })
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
