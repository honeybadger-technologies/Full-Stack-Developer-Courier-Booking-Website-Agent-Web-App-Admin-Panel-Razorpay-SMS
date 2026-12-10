import { NextResponse, NextRequest } from 'next/server'
import { listOrders, createOrder, updateOrder } from '@/lib/store'
import { orderSchema } from '@/lib/validators'
import { requireRole } from '@/lib/auth'
import { calculatePrice } from '@/lib/pricing'
import { type Role, type OrderStatus } from '@/lib/store'

async function guard(allowed: Role[]) {
  const user = await requireRole(allowed)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  return user
}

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
    const order = updateOrder(orderId, body)
    if (!order) return NextResponse.json({ error: 'Order not found' }, { status: 404 })
    return NextResponse.json(order)
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  }
}
