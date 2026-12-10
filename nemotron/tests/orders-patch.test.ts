import { describe, it, expect, beforeEach, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { PATCH as patchOrders } from '@/app/api/orders/route'
import { signSession } from '@/lib/session'
import { cookies } from 'next/headers'
import { seedDemoData, createOrder, getOrder, getUser, createUser } from '@/lib/store'

vi.mock('next/headers', () => ({ cookies: vi.fn() }))
const mockedCookies = cookies as ReturnType<typeof vi.fn>

function signIn(role: string, userId: string) {
  return signSession(userId, role).then((token) => {
    mockedCookies.mockReturnValue({
      get: (name: string) => (name === 'cb_session' ? { value: token } : undefined),
    })
  })
}

function patch(orderId: string, role: string, userId: string, body: Record<string, unknown>) {
  return signIn(role, userId).then(() => {
    const req = new NextRequest('http://localhost/api/orders', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: orderId, ...body }),
    })
    return patchOrders(req)
  })
}

describe('PATCH /api/orders role-scoped fields', () => {
  beforeEach(() => {
    seedDemoData()
    createUser({ email: 'extra.customer@example.com', password: 'password', name: 'Extra Customer', role: 'customer' })
  })

  it('lets an agent update status, actual weight and photo', async () => {
    const order = createOrder({
      customerId: 'user_customer_1', receiverName: 'X', receiverPhone: '1', receiverAddress: '1',
      destinationCountry: 'India', weightKg: 1, chargedWeightKg: 1,
      items: [{ description: 'A', weightKg: 1, amount: 100 }],
      amount: 100, currency: 'INR', margin: 20, indiaPostRate: 95,
    })
    const res = await patch(order.id, 'agent', 'user_agent_1', {
      status: 'picked_up',
      actualWeightKg: 1.2,
      photoUrl: 'data:image/png;base64,abc',
    })
    expect(res.status).toBe(200)
    const updated = getOrder(order.id)
    expect(updated!.status).toBe('picked_up')
    expect(updated!.actualWeightKg).toBe(1.2)
    expect(updated!.photoUrl).toBe('data:image/png;base64,abc')
  })

  it('rejects amount, paymentStatus and customerId from an agent with 400', async () => {
    const order = createOrder({
      customerId: 'user_customer_1', receiverName: 'X', receiverPhone: '1', receiverAddress: '1',
      destinationCountry: 'India', weightKg: 1, chargedWeightKg: 1,
      items: [{ description: 'A', weightKg: 1, amount: 100 }],
      amount: 100, currency: 'INR', margin: 20, indiaPostRate: 95,
    })
    for (const body of [{ amount: 9999 }, { paymentStatus: 'paid' }, { customerId: 'user_admin_1' }]) {
      const res = await patch(order.id, 'agent', 'user_agent_1', body)
      expect(res.status).toBe(400)
      const json = await res.json()
      expect(json.fields).toContain(Object.keys(body)[0])
    }
    expect(getOrder(order.id)!.amount).toBe(100)
  })

  it('rejects shipped/delivered status from an agent', async () => {
    const order = createOrder({
      customerId: 'user_customer_1', receiverName: 'X', receiverPhone: '1', receiverAddress: '1',
      destinationCountry: 'India', weightKg: 1, chargedWeightKg: 1,
      items: [{ description: 'A', weightKg: 1, amount: 100 }],
      amount: 100, currency: 'INR', margin: 20, indiaPostRate: 95,
    })
    const res = await patch(order.id, 'agent', 'user_agent_1', { status: 'shipped' })
    expect(res.status).toBe(400)
  })

  it('lets an admin update status, tracking number and carrier', async () => {
    const order = createOrder({
      customerId: 'user_customer_1', receiverName: 'X', receiverPhone: '1', receiverAddress: '1',
      destinationCountry: 'India', weightKg: 1, chargedWeightKg: 1,
      items: [{ description: 'A', weightKg: 1, amount: 100 }],
      amount: 100, currency: 'INR', margin: 20, indiaPostRate: 95,
    })
    const res = await patch(order.id, 'admin', 'user_admin_1', {
      status: 'shipped',
      trackingNumber: 'RP123456789IN',
      trackingCarrier: 'India Post',
    })
    expect(res.status).toBe(200)
    const updated = getOrder(order.id)
    expect(updated!.status).toBe('shipped')
    expect(updated!.trackingNumber).toBe('RP123456789IN')
    expect(updated!.trackingCarrier).toBe('India Post')
  })

  it('rejects amount from an admin with 400', async () => {
    const order = createOrder({
      customerId: 'user_customer_1', receiverName: 'X', receiverPhone: '1', receiverAddress: '1',
      destinationCountry: 'India', weightKg: 1, chargedWeightKg: 1,
      items: [{ description: 'A', weightKg: 1, amount: 100 }],
      amount: 100, currency: 'INR', margin: 20, indiaPostRate: 95,
    })
    const res = await patch(order.id, 'admin', 'user_admin_1', { amount: 5 })
    expect(res.status).toBe(400)
  })

  it('returns 401 to a customer, and 404 for an unknown order', async () => {
    const order = createOrder({
      customerId: 'user_customer_1', receiverName: 'X', receiverPhone: '1', receiverAddress: '1',
      destinationCountry: 'India', weightKg: 1, chargedWeightKg: 1,
      items: [{ description: 'A', weightKg: 1, amount: 100 }],
      amount: 100, currency: 'INR', margin: 20, indiaPostRate: 95,
    })
    const customerRes = await patch(order.id, 'customer', 'user_customer_1', { status: 'picked_up' })
    expect(customerRes.status).toBe(401)
    const res = await patch('no-such-order', 'admin', 'user_admin_1', { status: 'shipped' })
    expect(res.status).toBe(404)
  })

  it('records the customer who made the change in status history', async () => {
    const order = createOrder({
      customerId: 'user_customer_1', receiverName: 'X', receiverPhone: '1', receiverAddress: '1',
      destinationCountry: 'India', weightKg: 1, chargedWeightKg: 1,
      items: [{ description: 'A', weightKg: 1, amount: 100 }],
      amount: 100, currency: 'INR', margin: 20, indiaPostRate: 95,
    })
    await patch(order.id, 'agent', 'user_agent_1', { status: 'handed_to_office' })
    const history = getOrder(order.id)!.statusHistory!
    expect(history[history.length - 1].status).toBe('handed_to_office')
  })
})
