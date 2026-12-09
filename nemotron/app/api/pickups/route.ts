import { NextResponse } from 'next/server'
import { listPickups, createPickup, updatePickup, getOrder, listOrders } from '@/lib/store'
import { currentUser } from '@/lib/auth'
import { Role } from '@/lib/store'

export async function GET(req: Request) {
  const user = await currentUser()
  if (!user || (user.role !== 'agent' && user.role !== 'admin')) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const { searchParams } = new URL(req.url)
  const agentId = searchParams.get('agentId') || (user.role === 'agent' ? user.id : undefined)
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
  if (!user || user.role !== 'agent') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  try {
    const { orderId } = await req.json()
    const order = getOrder(orderId)
    if (!order) return NextResponse.json({ error: 'Order not found' }, { status: 404 })
    const pickup = createPickup({ orderId, agentId: user.id })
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
