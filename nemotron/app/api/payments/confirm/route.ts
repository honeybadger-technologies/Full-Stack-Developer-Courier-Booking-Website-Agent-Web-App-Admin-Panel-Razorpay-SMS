import { NextResponse } from 'next/server'
import { getOrder, updateOrder, createPayment, listPayments, recordNotification } from '@/lib/store'
import { getRazorpayAdapter } from '@/lib/payments'
import { SMS_EVENTS, EMAIL_EVENTS } from '@/lib/notifications'
import { requireRole } from '@/lib/auth'

export async function POST(req: Request) {
  const user = await requireRole(['customer'])
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  try {
    const { orderId, razorpayPaymentId, razorpayOrderId, razorpaySignature } = await req.json()
    const order = getOrder(orderId)
    if (!order || order.customerId !== user.id) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 })
    }
    const adapter = getRazorpayAdapter()
    const ok = await adapter.verifyPayment({
      razorpayOrderId, razorpayPaymentId, razorpaySignature: razorpaySignature || '',
    })
    if (!ok) return NextResponse.json({ error: 'Payment verification failed' }, { status: 400 })
    const updated = updateOrder(orderId, {
      paymentStatus: 'paid',
      razorpayPaymentId,
      razorpayOrderId,
      status: 'picked_up',
    })
    if (updated) {
      createPayment({ orderId, amount: order.amount, method: 'razorpay', status: 'paid', reference: razorpayPaymentId })
      recordNotification({ channel: 'sms', to: order.receiverPhone, event: SMS_EVENTS.booked, message: `Your parcel ${order.orderNumber} is booked and paid.`, status: 'sent' })
      recordNotification({ channel: 'email', to: user.email ?? '', event: EMAIL_EVENTS.booked, message: `Your parcel ${order.orderNumber} is booked and paid.`, status: 'sent' })
    }
    return NextResponse.json({ ok: true, order: updated })
  } catch {
    return NextResponse.json({ error: 'Payment confirmation failed' }, { status: 400 })
  }
}

export async function GET() {
  return NextResponse.json({ mode: process.env.RAZORPAY_KEY_ID ? 'live' : 'test' })
}
