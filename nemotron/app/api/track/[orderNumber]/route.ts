import { NextResponse } from 'next/server'
import { getOrder } from '@/lib/store'

// Public tracking endpoint: no session required. Returns only what a tracking
// page needs — order number, status, status history, and the India Post
// tracking number/link. Never names, phones, or addresses.
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ orderNumber: string }> }
) {
  const { orderNumber } = await params
  const order = getOrder(orderNumber)
  if (!order) return NextResponse.json({ error: 'Order not found' }, { status: 404 })

  return NextResponse.json({
    orderNumber: order.orderNumber,
    status: order.status,
    statusHistory: order.statusHistory ?? [],
    trackingNumber: order.trackingNumber,
    trackingCarrier: order.trackingCarrier,
    trackingLink: order.trackingNumber
      ? `https://track.indiapost.gov.in/${order.trackingNumber}`
      : undefined,
  })
}
