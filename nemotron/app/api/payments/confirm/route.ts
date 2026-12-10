import { NextResponse } from 'next/server'
import { getOrder, updateOrder, createPayment, getUser } from '@/lib/store'
import { getRazorpayAdapter } from '@/lib/payments'
import { SMS_EVENTS, notifyCustomer } from '@/lib/notifications'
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

    const payingBalance = order.balanceDue !== undefined && order.balanceDue > 0
    const amount = payingBalance ? order.balanceDue! : order.amount

    const updated = updateOrder(orderId, {
      paymentStatus: 'paid',
      razorpayPaymentId,
      razorpayOrderId,
      ...(payingBalance
        ? { balanceDue: undefined, creditDue: undefined }
        : {}),
    })
    if (updated) {
      createPayment({ orderId, amount, method: 'razorpay', status: 'paid', reference: razorpayPaymentId })
      const customer = getUser(order.customerId)
      if (customer) {
        if (payingBalance) {
          await notifyCustomer(order, customer, SMS_EVENTS.balancePaid, `Balance of ₹${amount} paid. Your parcel ${order.orderNumber} is fully paid.`).catch(() => {})
        } else if (order.paymentStatus !== 'paid') {
          await notifyCustomer(order, customer, SMS_EVENTS.booked).catch(() => {})
        }
      }
    }
    return NextResponse.json({ ok: true, order: updated })
  } catch {
    return NextResponse.json({ error: 'Payment confirmation failed' }, { status: 400 })
  }
}

export async function GET() {
  return NextResponse.json({ mode: process.env.RAZORPAY_KEY_ID ? 'live' : 'test' })
}
