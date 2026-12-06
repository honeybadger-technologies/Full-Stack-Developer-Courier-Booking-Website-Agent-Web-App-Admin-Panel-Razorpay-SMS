// Order lifecycle state machine.
// States: quoted -> booked -> picked_up -> shipped -> delivered
// Illegal transitions throw. Every transition records a timestamp.

export type OrderStatus = 'quoted' | 'booked' | 'picked_up' | 'shipped' | 'delivered'

const VALID_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  quoted: ['booked'],
  booked: ['picked_up'],
  picked_up: ['shipped'],
  shipped: ['delivered'],
  delivered: [],
}

export interface Parcel {
  id: string
  weightKg: number
  actualWeightKg?: number   // set by agent at pickup; triggers re-calculation if different
  photoUrl?: string         // parcel photo taken by agent
  qrCode: string            // pre-printed sticker QR code
}

export interface Order {
  id: string
  customerId: string
  parcels: Parcel[]
  destinationCountry: string
  totalWeightKg: number
  basePaise: number
  marginPaise: number
  subtotalPaise: number
  gstPaise: number
  totalPaise: number
  balanceDuePaise: number   // additional amount if actual weight > quoted weight
  status: OrderStatus
  createdAt: string
  updatedAt: string
  trackingNumber?: string   // India Post tracking number, set by admin
  indiaPostTrackingLink?: string
}

export interface OrderTransitionResult {
  order: Order
  previousStatus: OrderStatus
  newStatus: OrderStatus
}

export function createOrder({
  id,
  customerId,
  parcels,
  destinationCountry,
  marginPaise,
}: {
  id: string
  customerId: string
  parcels: { weightKg: number; qrCode: string }[]
  destinationCountry: string
  marginPaise: number
}): Order {
  const totalWeightKg = parcels.reduce((sum, p) => sum + p.weightKg, 0)

  // Compute price from the first parcel's destination; all parcels in an order
  // share the same destination for now.
  const country = destinationCountry as any
  const { basePaise, subtotalPaise, gstPaise, totalPaise } = computePriceInline(
    totalWeightKg,
    country,
    marginPaise,
  )

  const now = new Date().toISOString()

  return {
    id,
    customerId,
    parcels: parcels.map((p, i) => ({
      id: `parc_${id}_${i}`,
      weightKg: p.weightKg,
      qrCode: p.qrCode,
    })),
    destinationCountry,
    totalWeightKg,
    basePaise,
    marginPaise,
    subtotalPaise,
    gstPaise,
    totalPaise,
    balanceDuePaise: 0,
    status: 'quoted',
    createdAt: now,
    updatedAt: now,
  }
}

// Inline pricing so orders.ts doesn't import pricing.ts (keeps the domain pure).
function computePriceInline(weightKg: number, country: string, marginPaise: number) {
  const slabs = Math.ceil(weightKg / 0.5)
  const baseRates: Record<string, number> = {
    IN: 12000, US: 45000, GB: 42000, AE: 38000, SG: 36000, CA: 44000, AU: 43000, OTHER: 50000
  }
  const base = slabs * (baseRates[country] ?? baseRates.OTHER)
  const subtotal = base + marginPaise
  const gst = Math.round((subtotal * 18) / 100)
  const total = subtotal + gst
  return { basePaise: base, subtotalPaise: subtotal, gstPaise: gst, totalPaise: total }
}

export function transitionOrder(order: Order, newStatus: OrderStatus): OrderTransitionResult {
  const allowed = VALID_TRANSITIONS[order.status]
  if (!allowed.includes(newStatus)) {
    throw new Error(
      `Illegal transition: ${order.status} -> ${newStatus}. Allowed from ${order.status}: ${allowed.join(', ')}`,
    )
  }

  const now = new Date().toISOString()
  const previousStatus = order.status

  return {
    order: { ...order, status: newStatus, updatedAt: now },
    previousStatus,
    newStatus,
  }
}

export function setTrackingNumber(order: Order, trackingNumber: string): Order {
  if (!trackingNumber || trackingNumber.trim().length === 0) {
    throw new Error('tracking number must not be empty')
  }
  const indiaPostLink = `https://track.indiapost.gov.in/?consignmentNo=${encodeURIComponent(trackingNumber)}`
  return {
    ...order,
    trackingNumber,
    indiaPostTrackingLink: indiaPostLink,
    updatedAt: new Date().toISOString(),
  }
}

export function updateWeightAndBalance(order: Order, actualWeightKg: number): Order {
  if (actualWeightKg <= 0) throw new Error('actual weight must be greater than 0')

  const country = order.destinationCountry as any
  const { totalPaise: newTotal } = computePriceInline(actualWeightKg, country, order.marginPaise)

  const balanceDuePaise = Math.max(0, newTotal - order.totalPaise)

  return {
    ...order,
    totalWeightKg: actualWeightKg,
    totalPaise: newTotal,
    balanceDuePaise,
    updatedAt: new Date().toISOString(),
  }
}

export function addParcelPhoto(order: Order, parcelId: string, photoUrl: string): Order {
  const parcel = order.parcels.find((p) => p.id === parcelId)
  if (!parcel) throw new Error(`parcel ${parcelId} not found in order ${order.id}`)

  return {
    ...order,
    parcels: order.parcels.map((p) => (p.id === parcelId ? { ...p, photoUrl } : p)),
    updatedAt: new Date().toISOString(),
  }
}
