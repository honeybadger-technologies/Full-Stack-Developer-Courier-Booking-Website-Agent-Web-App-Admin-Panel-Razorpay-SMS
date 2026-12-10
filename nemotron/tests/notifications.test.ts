import { describe, it, expect, beforeEach, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { POST as postOrders } from '@/app/api/orders/route'
import { PATCH as patchOrders } from '@/app/api/orders/route'
import { signSession } from '@/lib/session'
import { cookies } from 'next/headers'
import {
  seedDemoData, createOrder, getOrder, getUser, listNotifications,
} from '@/lib/store'

vi.mock('next/headers', () => ({ cookies: vi.fn() }))
const mockedCookies = cookies as ReturnType<typeof vi.fn>

function signIn(role: string, userId: string) {
  return signSession(userId, role).then((token) => {
    mockedCookies.mockReturnValue({
      get: (name: string) => (name === 'cb_session' ? { value: token } : undefined),
    })
  })
}

function postOrder(role: string, userId: string, body: Record<string, unknown>) {
  return signIn(role, userId).then(() => {
    const req = new NextRequest('http://localhost/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    return postOrders(req)
  })
}

function patchOrder(orderId: string, role: string, userId: string, body: Record<string, unknown>) {
  return signIn(role, userId).then(() => {
    const req = new NextRequest('http://localhost/api/orders', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: orderId, ...body }),
    })
    return patchOrders(req)
  })
}

function newOrder() {
  return createOrder({
    customerId: 'user_customer_1', receiverName: 'Receiver', receiverPhone: '+91 98765 43210',
    receiverAddress: '42, Karol Bagh, New Delhi', destinationCountry: 'India',
    weightKg: 1, chargedWeightKg: 1,
    items: [{ description: 'Documents', weightKg: 1, amount: 0 }],
    amount: 115, currency: 'INR', margin: 20, indiaPostRate: 95,
  })
}

// Notifications accumulate in the shared store across tests, so scope every
// assertion to the current order number (named in each message).
function notifsFor(orderNumber: string) {
  return listNotifications().filter((n) => n.message.includes(orderNumber))
}

describe('customer notifications at booked / picked up / shipped / delivered', () => {
  beforeEach(() => seedDemoData())

  it('sends SMS and email to the account holder when an order is booked', async () => {
    const res = await postOrder('customer', 'user_customer_1', {
      receiverName: 'Receiver', receiverPhone: '+91 98765 43210',
      receiverAddress: '42, Karol Bagh, New Delhi', destinationCountry: 'India',
      weightKg: 1,
      items: [{ description: 'Documents', weightKg: 1, amount: 0 }],
    })
    expect(res.status).toBe(201)
    const json = await res.json()
    const { orderNumber } = json

    const booked = notifsFor(orderNumber).filter((n) => n.event === 'parcel_booked')
    expect(booked.map((n) => [n.channel, n.to]).sort()).toEqual([
      ['email', 'customer@example.com'],
      ['sms', '+91 98765 43210'],
    ])
    expect(booked[0].message).toContain('has been booked')
  })

  it('sends SMS and email when an agent marks the parcel picked up', async () => {
    const order = newOrder()
    const res = await patchOrder(order.id, 'agent', 'user_agent_1', { status: 'picked_up' })
    expect(res.status).toBe(200)

    const picked = notifsFor(order.orderNumber).filter((n) => n.event === 'parcel_picked_up')
    expect(picked.map((n) => [n.channel, n.to]).sort()).toEqual([
      ['email', 'customer@example.com'],
      ['sms', '+91 98765 43210'],
    ])
  })

  it('sends SMS and email when an admin ships and delivers', async () => {
    const order = newOrder()

    const shipped = await patchOrder(order.id, 'admin', 'user_admin_1', { status: 'shipped' })
    expect(shipped.status).toBe(200)

    const delivered = await patchOrder(order.id, 'admin', 'user_admin_1', { status: 'delivered' })
    expect(delivered.status).toBe(200)

    const shippedNotifs = notifsFor(order.orderNumber).filter((n) => n.event === 'parcel_shipped')
    expect(shippedNotifs.map((n) => [n.channel, n.to]).sort()).toEqual([
      ['email', 'customer@example.com'],
      ['sms', '+91 98765 43210'],
    ])
    const deliveredNotifs = notifsFor(order.orderNumber).filter((n) => n.event === 'parcel_delivered')
    expect(deliveredNotifs.map((n) => [n.channel, n.to]).sort()).toEqual([
      ['email', 'customer@example.com'],
      ['sms', '+91 98765 43210'],
    ])
  })

  it('does not notify when the status is unchanged', async () => {
    const order = newOrder()
    await patchOrder(order.id, 'agent', 'user_agent_1', { status: 'picked_up' })
    const before = listNotifications().length
    await patchOrder(order.id, 'agent', 'user_agent_1', { status: 'picked_up' })
    expect(listNotifications().length).toBe(before)
  })

  it('notifies the account holder, not the receiver phone, when they differ', async () => {
    const order = createOrder({
      customerId: 'user_customer_1', receiverName: 'Receiver', receiverPhone: '+91 11111 11111',
      receiverAddress: '42, Karol Bagh, New Delhi', destinationCountry: 'India',
      weightKg: 1, chargedWeightKg: 1,
      items: [{ description: 'Documents', weightKg: 1, amount: 0 }],
      amount: 115, currency: 'INR', margin: 20, indiaPostRate: 95,
    })
    await patchOrder(order.id, 'admin', 'user_admin_1', { status: 'shipped' })
    const notifs = notifsFor(order.orderNumber).filter((n) => n.event === 'parcel_shipped')
    expect(notifs.map((n) => n.to).sort()).toEqual(['+91 98765 43210', 'customer@example.com'])
    const customer = getUser('user_customer_1')
    expect(customer!.phone).toBe('+91 98765 43210')
  })
})
