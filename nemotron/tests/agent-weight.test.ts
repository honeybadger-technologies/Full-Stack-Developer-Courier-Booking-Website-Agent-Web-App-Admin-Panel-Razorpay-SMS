import { describe, it, expect, beforeEach, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { PATCH as patchPickup } from '@/app/api/pickups/[id]/route'
import { signSession } from '@/lib/session'
import { cookies } from 'next/headers'
import {
  seedDemoData, createOrder, createPickup, getOrder, getUser, listNotifications, updateOrder,
} from '@/lib/store'
import { calculatePrice } from '@/lib/pricing'

vi.mock('next/headers', () => ({ cookies: vi.fn() }))
const mockedCookies = cookies as ReturnType<typeof vi.fn>

function signIn(role: string, userId: string) {
  return signSession(userId, role).then((token) => {
    mockedCookies.mockReturnValue({
      get: (name: string) => (name === 'cb_session' ? { value: token } : undefined),
    })
  })
}

function patchPickupOrder(pickupId: string, role: string, userId: string, body: Record<string, unknown>) {
  return signIn(role, userId).then(() => {
    const req = new NextRequest(`http://localhost/api/pickups/${pickupId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    return patchPickup(req, { params: Promise.resolve({ id: pickupId }) })
  })
}

describe('agent records actual weight (server-side reprice)', () => {
  beforeEach(() => seedDemoData())

  it('reprices a 1.2 kg USA order to 2.4 kg, stores the balance and sends an SMS pay link', async () => {
    // USA 1-2 kg tier: 1600 + 150 = 1750. USA 2-5 kg tier: 2200 + 150 = 2350.
    expect(calculatePrice('USA', 1.2).total).toBe(1750)
    expect(calculatePrice('USA', 2.4).total).toBe(2350)

    const order = createOrder({
      customerId: 'user_customer_1', receiverName: 'USA Receiver', receiverPhone: '+91 99999 00001',
      receiverAddress: '123 Main Street, New York, USA', destinationCountry: 'USA',
      weightKg: 1.2, chargedWeightKg: 1.2,
      items: [{ description: 'Gadget', weightKg: 1.2, amount: 0 }],
      amount: 1750, currency: 'INR', margin: 150, indiaPostRate: 1600,
    })
    const pickup = createPickup({ orderId: order.id, agentId: 'user_agent_1' })

    const res = await patchPickupOrder(pickup.id, 'agent', 'user_agent_1', {
      actualWeightKg: 2.4,
      status: 'handed_to_office',
    })
    expect(res.status).toBe(200)

    const updated = getOrder(order.id)
    expect(updated!.amount).toBe(2350)
    expect(updated!.actualWeightKg).toBe(2.4)
    expect(updated!.balanceDue).toBe(600)
    expect(updated!.creditDue).toBeUndefined()

    // The agent's message reflects what the server did.
    const json = await res.json()
    expect(json.repriced).toEqual({
      previousAmount: 1750,
      newAmount: 2350,
      balance: 600,
      rateId: expect.any(String),
      // The balance-due SMS goes to the account holder (customer's phone), not
      // the receiver phone.
      smsTo: '+91 98765 43210',
    })

    // An SMS with the pay link is recorded for the account holder.
    const notifications = listNotifications()
    const sms = notifications.find((n) => n.channel === 'sms' && n.event === 'balance_payment_due' && n.message.includes(order.orderNumber))
    expect(sms).toBeDefined()
    expect(sms!.to).toBe('+91 98765 43210')
    expect(sms!.message).toContain(`/pay/${order.orderNumber}`)
  })

  it('stores a credit when the actual weight lowers the price and sends no SMS', async () => {
    const order = createOrder({
      customerId: 'user_customer_1', receiverName: 'X', receiverPhone: '1', receiverAddress: '1',
      destinationCountry: 'India', weightKg: 1, chargedWeightKg: 1,
      items: [{ description: 'A', weightKg: 1, amount: 100 }],
      amount: 1150, currency: 'INR', margin: 20, indiaPostRate: 95,
    })
    const pickup = createPickup({ orderId: order.id, agentId: 'user_agent_1' })

    const res = await patchPickupOrder(pickup.id, 'agent', 'user_agent_1', {
      actualWeightKg: 0.4,
      status: 'picked_up',
    })
    expect(res.status).toBe(200)

    const updated = getOrder(order.id)
    expect(updated!.amount).toBe(60) // India 0-0.5 kg: 40 + 20
    expect(updated!.creditDue).toBe(1090)
    expect(updated!.balanceDue).toBeUndefined()

    const notifications = listNotifications()
    expect(notifications.find((n) => n.event === 'balance_payment_due' && n.message.includes(order.orderNumber))).toBeUndefined()
  })

  it('returns 400 when no rate exists for the actual weight', async () => {
    const order = createOrder({
      customerId: 'user_customer_1', receiverName: 'X', receiverPhone: '1', receiverAddress: '1',
      destinationCountry: 'USA', weightKg: 1, chargedWeightKg: 1,
      items: [{ description: 'A', weightKg: 1, amount: 100 }],
      amount: 100, currency: 'INR', margin: 20, indiaPostRate: 1600,
    })
    const pickup = createPickup({ orderId: order.id, agentId: 'user_agent_1' })

    const res = await patchPickupOrder(pickup.id, 'agent', 'user_agent_1', {
      actualWeightKg: 999,
      status: 'picked_up',
    })
    expect(res.status).toBe(400)
  })

  it('returns 401 to a non-agent', async () => {
    const order = createOrder({
      customerId: 'user_customer_1', receiverName: 'X', receiverPhone: '1', receiverAddress: '1',
      destinationCountry: 'India', weightKg: 1, chargedWeightKg: 1,
      items: [{ description: 'A', weightKg: 1, amount: 100 }],
      amount: 100, currency: 'INR', margin: 20, indiaPostRate: 95,
    })
    const pickup = createPickup({ orderId: order.id, agentId: 'user_agent_1' })
    const res = await patchPickupOrder(pickup.id, 'customer', 'user_customer_1', {
      actualWeightKg: 2,
      status: 'picked_up',
    })
    expect(res.status).toBe(401)
  })
})
