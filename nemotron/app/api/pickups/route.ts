import { NextResponse } from 'next/server'
import { listPickups, createPickup, updatePickup, getOrder } from '@/lib/store'
import { currentUser } from '@/lib/auth'

export async function GET(req: Request) {
  const user = await currentUser()
  if (!user || (user.role !== 'agent' && user.role !== 'admin')) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const { searchParams } = new URL(req.url)
  // Only filter by agent when explicitly requested; otherwise the agent
  // dashboard shows every pickup (including customer-scheduled ones that are
  // not yet assigned to an agent).
  const agentId = searchParams.get('agentId') || undefined
  const status = searchParams.get('status') || undefined
  const pickups = listPickups({ agentId, status })
  // Enrich with order details
  const enriched = await Promise.all(pickups.map(async (p) => {
    const order = getOrder(p.orderId)
    return { ...p, order }
  }))
  return NextResponse.json(enriched)
}

export async function POST(req: Request) {
  const user = await currentUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  try {
    const { orderId } = await req.json()
    const order = getOrder(orderId)
    if (!order) return NextResponse.json({ error: 'Order not found' }, { status: 404 })
    if (user.role === 'customer' && order.customerId !== user.id) {
      return NextResponse.json({ error: 'Not your order' }, { status: 403 })
    }
    // Agents own the pickups they create; customer-scheduled pickups are
    // unassigned until an agent takes them (the dashboard lists all pickups).
    const pickup = createPickup({
      orderId,
      agentId: user.role === 'agent' ? user.id : undefined,
    })
    return NextResponse.json(pickup, { status: 201 })
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  }
}

export async function PATCH(req: Request) {
  const user = await currentUser()
  if (!user || (user.role !== 'agent' && user.role !== 'admin')) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const { searchParams } = new URL(req.url)
  const pickupId = searchParams.get('id')
  if (!pickupId) return NextResponse.json({ error: 'Pickup id required' }, { status: 400 })
  try {
    const body = await req.json()
    const pickup = updatePickup(pickupId, body)
    if (!pickup) return NextResponse.json({ error: 'Pickup not found' }, { status: 404 })
    return NextResponse.json(pickup)
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  }
}
