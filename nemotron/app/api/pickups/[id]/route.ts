import { NextResponse, NextRequest } from 'next/server'
import { getOrder, getPickup, getUser, recordNotification, type Order, updateOrder, updatePickup } from '@/lib/store'
import { calculatePrice, type PriceBreakdown } from '@/lib/pricing'
import { getNotificationProvider, SMS_EVENTS, STATUS_NOTIFICATION_EVENTS, notifyCustomer } from '@/lib/notifications'
import { requireRole } from '@/lib/auth'

async function guard() {
  const user = await requireRole(['agent'])
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  return user
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await guard()
  if (user instanceof NextResponse) return user
  const { id } = await params
  const pickup = getPickup(id)
  if (!pickup) return NextResponse.json({ error: 'Pickup not found' }, { status: 404 })

  try {
    const body = await req.json()
    const { actualWeightKg, photoUrl, status } = body

    const pickupUpdates: { actualWeightKg?: number; photoUrl?: string; status?: 'picked_up' | 'handed_to_office' } = {}
    if (actualWeightKg !== undefined) pickupUpdates.actualWeightKg = Number(actualWeightKg)
    if (photoUrl !== undefined) pickupUpdates.photoUrl = photoUrl
    if (status !== undefined) pickupUpdates.status = status

    const updatedPickup = updatePickup(id, pickupUpdates)
    if (!updatedPickup) return NextResponse.json({ error: 'Pickup not found' }, { status: 404 })

    const order = getOrder(updatedPickup.orderId)
    if (!order) return NextResponse.json({ error: 'Order not found' }, { status: 404 })
    const previousStatus = order.status

    const orderUpdates: Partial<Order> = {}
    if (actualWeightKg !== undefined) orderUpdates.actualWeightKg = Number(actualWeightKg)
    if (photoUrl !== undefined) orderUpdates.photoUrl = photoUrl
    if (status !== undefined) orderUpdates.status = status

    let repriced: { previousAmount: number; newAmount: number; balance: number; rateId?: string; smsTo?: string } | null = null
    let price: PriceBreakdown | undefined
    const customer = getUser(order.customerId)
    const smsTo = customer?.phone || order.receiverPhone

    // Reprice on the server from the rate table. The customer can never
    // dictate the amount — only the agent's measured weight drives it.
    if (actualWeightKg !== undefined && Number(actualWeightKg) > 0 && order.chargedWeightKg && Number(actualWeightKg) !== order.chargedWeightKg) {
      try {
        price = calculatePrice(order.destinationCountry, Number(actualWeightKg))
      } catch {
        return NextResponse.json(
          { error: `No shipping rate for ${order.destinationCountry} at ${Number(actualWeightKg)} kg` },
          { status: 400 }
        )
      }
      const balance = price.total - order.amount
      orderUpdates.amount = price.total
      orderUpdates.indiaPostRate = price.indiaPostRate
      orderUpdates.margin = price.margin
      if (balance > 0) {
        // The order now has an outstanding balance again, so it is no longer
        // fully paid until the customer settles it.
        orderUpdates.balanceDue = balance
        orderUpdates.creditDue = undefined
        orderUpdates.paymentStatus = 'pending'
      } else if (balance < 0) {
        orderUpdates.creditDue = -balance
        orderUpdates.balanceDue = undefined
      } else {
        orderUpdates.balanceDue = undefined
        orderUpdates.creditDue = undefined
      }
      repriced = { previousAmount: order.amount, newAmount: price.total, balance, rateId: price.rateId, smsTo }
    }

    const updated = updateOrder(order.id, orderUpdates)
    if (!updated) return NextResponse.json({ error: 'Order not found' }, { status: 404 })

    // Notify the account holder when the agent changes the status.
    if (status !== undefined && status !== previousStatus) {
      const customer = getUser(order.customerId)
      const event = STATUS_NOTIFICATION_EVENTS[status as keyof typeof STATUS_NOTIFICATION_EVENTS]
      if (customer && event) {
        let extra
        if (status === 'shipped' && (updated.trackingNumber || updated.trackingLink)) {
          extra = `Tracking ${updated.trackingNumber}: ${`https://track.indiapost.gov.in/${updated.trackingNumber}`}`
        }
        await notifyCustomer(updated, customer, event, extra).catch(() => {})
      }
    }

    // When there is a balance due, send the customer an SMS with a link to
    // pay it on /pay/<orderNumber>. Credits need no payment.
    if (repriced && repriced.balance > 0 && price) {
      const to = smsTo
      const payLink = `/pay/${updated.orderNumber}`
      const message = `Your parcel ${updated.orderNumber} weighed ${Number(actualWeightKg)} kg (charged ${order.chargedWeightKg} kg). New total ₹${price.total}. Balance due ₹${repriced.balance.toFixed(0)}. Pay the balance: ${payLink}`
      if (to) {
        try {
          const provider = getNotificationProvider()
          const result = await provider.sendSMS({ to, message }).catch(() => ({ ref: '', ok: false }))
          recordNotification({ channel: 'sms', to, event: SMS_EVENTS.balanceDue, message, status: result.ok ? 'sent' : 'failed', providerRef: result.ref })
        } catch {
          // Notification failure must not roll the weight update back.
        }
      }
    }

    return NextResponse.json({ order: updated, pickup: updatedPickup, repriced })
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  }
}
