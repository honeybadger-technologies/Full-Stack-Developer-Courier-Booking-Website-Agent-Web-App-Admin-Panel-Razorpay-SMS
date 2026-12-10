import { NextResponse, NextRequest } from 'next/server'
import { listOrders, createOrder, getOrder, updateOrder, getUser } from '@/lib/store'
import { orderSchema } from '@/lib/validators'
import { requireRole } from '@/lib/auth'
import { calculatePrice } from '@/lib/pricing'
import { notifyCustomer, SMS_EVENTS, STATUS_NOTIFICATION_EVENTS } from '@/lib/notifications'
import { type Role, type OrderStatus, type Order } from '@/lib/store'

async function guard(allowed: Role[]) {
  const user = await requireRole(allowed)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  return user
}

// Fields each role may change on PATCH /api/orders. Anything else is rejected
// with 400 so an agent cannot, for example, rewrite the amount or payment
// status, and an admin cannot touch agent-side weight/photo fields.
const AGENT_FIELDS = ['status', 'actualWeightKg', 'photoUrl']
const AGENT_STATUSES: OrderStatus[] = ['picked_up', 'handed_to_office']
const ADMIN_FIELDS = ['status', 'trackingNumber', 'trackingCarrier']


export async function GET(req: NextRequest) {
  const user = await guard(['customer', 'agent', 'admin'])
  if (user instanceof NextResponse) return user
  const { searchParams } = new URL(req.url)
  const customerId = searchParams.get('customerId') || undefined
  const agentId = searchParams.get('agentId') || undefined
  const status = searchParams.get('status') || undefined
  const filters: { customerId?: string; agentId?: string; status?: OrderStatus } = {}
  if (customerId) filters.customerId = customerId
  if (agentId) filters.agentId = agentId
  if (status) filters.status = status as OrderStatus
  // Customers only see their own orders unless they are admin/agent
  if (user.role === 'customer') filters.customerId = user.id
  return NextResponse.json(listOrders(filters))
}

export async function POST(req: NextRequest) {
  const user = await guard(['customer'])
  if (user instanceof NextResponse) return user
  try {
    const body = await req.json()
    const input = orderSchema.parse(body)
    const weightKg = input.items.reduce((s, it) => s + it.weightKg, 0)
    // Price the parcel server-side so the customer cannot dictate the rate.
    // No matching rate => refuse the booking with a clear error.
    let price: { indiaPostRate: number; margin: number; total: number; currency: string }
    try {
      price = calculatePrice(input.destinationCountry, weightKg)
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : 'No shipping rate available' },
        { status: 400 }
      )
    }
    const order = createOrder({
      customerId: user.id,
      receiverName: input.receiverName,
      receiverPhone: input.receiverPhone,
      receiverAddress: input.receiverAddress,
      destinationCountry: input.destinationCountry,
      destinationPincode: input.destinationPincode,
      weightKg,
      chargedWeightKg: weightKg,
      items: input.items.map((it) => ({ ...it, amount: price.total })),
      amount: price.total,
      currency: price.currency,
      margin: price.margin,
      indiaPostRate: price.indiaPostRate,
      pickupScheduledAt: undefined,
    })
    // Confirmation to the account holder (customer's own phone and email).
    await notifyCustomer(order, user, SMS_EVENTS.booked)
    return NextResponse.json(order, { status: 201 })
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  }
}

export async function PATCH(req: NextRequest) {
  const user = await guard(['admin', 'agent'])
  if (user instanceof NextResponse) return user
  const { searchParams } = new URL(req.url)
  let orderId = searchParams.get('id')
  try {
    const body = await req.json()
    orderId = orderId || body.id
    if (!orderId) return NextResponse.json({ error: 'Order id required' }, { status: 400 })
    const existing = getOrder(orderId)
    if (!existing) return NextResponse.json({ error: 'Order not found' }, { status: 404 })

    const allowed = user.role === 'admin' ? ADMIN_FIELDS : AGENT_FIELDS
    const patch: Partial<Order> = { ...body }
    delete patch.id
    const rejected = Object.keys(patch).filter((key) => !allowed.includes(key))
    if (rejected.length > 0) {
      return NextResponse.json(
        { error: 'Fields not allowed for your role', fields: rejected },
        { status: 400 }
      )
    }
    if (user.role === 'agent' && patch.status !== undefined && !AGENT_STATUSES.includes(patch.status as OrderStatus)) {
      return NextResponse.json(
        { error: `Agent status must be one of ${AGENT_STATUSES.join(', ')}` },
        { status: 400 }
      )
    }

    const order = updateOrder(orderId, patch)
    if (!order) return NextResponse.json({ error: 'Order not found' }, { status: 404 })

    // Notify the account holder whenever the status actually changes, no
    // matter whether the change came from an agent or an admin.
    if (patch.status !== undefined && patch.status !== existing.status) {
      const customer = getUser(order.customerId)
      const event = STATUS_NOTIFICATION_EVENTS[patch.status as OrderStatus]
      if (customer && event) {
        let extra
        if (patch.status === 'shipped' && (order.trackingNumber || order.trackingLink)) {
          extra = `Tracking ${order.trackingNumber}: ${order.trackingLink}`
        }
        await notifyCustomer(order, customer, event, extra).catch(() => {})
      }
    }

    return NextResponse.json(order)
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  }
}
