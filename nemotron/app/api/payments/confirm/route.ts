import { NextResponse } from 'next/server'
import { getOrder, updateOrder, createPayment, getUser } from '@/lib/store'
import { getRazorpayAdapter } from '@/lib/payments'
import { SMS_EVENTS, notifyCustomer } from '@/lib/notifications'
import { requireRole } from '@/lib/auth'

export async function POST(req: Request) {
  const user = await requireRole(['customer'])
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  try {
    const { orderId, orderIds, razorpayPaymentId, razorpayOrderId, razorpaySignature } = await req.json()
    const ids: string[] = orderIds && orderIds.length ? orderIds : orderId ? [orderId] : []
    if (ids.length === 0) {
      return NextResponse.json({ error: 'Order id required' }, { status: 400 })
    }
    const adapter = getRazorpayAdapter()
    const ok = await adapter.verifyPayment({
      razorpayOrderId: razorpayOrderId || '',
      razorpayPaymentId: razorpayPaymentId || '',
      razorpaySignature: razorpaySignature || '',
    })
    if (!ok) return NextResponse.json({ error: 'Payment verification failed' }, { status: 400 })

    const results: { orderId: string; orderNumber: string; amount: number }[] = []
    for (const id of ids) {
      const order = getOrder(id)
      if (!order || order.customerId !== user.id) {
        return NextResponse.json({ error: `Order not found: ${id}` }, { status: 404 })
      }
      // Store every payment against the order id (one key everywhere).
      const resolvedId = order.id
      const payingBalance = (order.balanceDue ?? 0) > 0
      const amount = payingBalance ? order.balanceDue! : order.amount

      const updated = updateOrder(resolvedId, {
        paymentStatus: 'paid',
        razorpayPaymentId,
        razorpayOrderId,
        ...(payingBalance ? { balanceDue: undefined, creditDue: undefined } : {}),
      })
      if (updated) {
        createPayment({ orderId: resolvedId, amount, method: 'razorpay', status: 'paid', reference: razorpayPaymentId })
        // "parcel booked" is sent once at booking time (POST /api/orders), so
        // paying must not repeat it. Only a balance payment notifies again.
        if (payingBalance) {
          const customer = getUser(order.customerId)
          if (customer) {
            await notifyCustomer(order, customer, SMS_EVENTS.balancePaid, `Balance of ₹${amount} paid. Your parcel ${order.orderNumber} is fully paid.`).catch(() => {})
          }
        }
      }
      results.push({ orderId: resolvedId, orderNumber: order.orderNumber, amount })
    }

    return NextResponse.json({ ok: true, orders: results })
  } catch {
    return NextResponse.json({ error: 'Payment confirmation failed' }, { status: 400 })
  }
}

export async function GET() {
  return NextResponse.json({ mode: process.env.RAZORPAY_KEY_ID ? 'live' : 'test' })
}
