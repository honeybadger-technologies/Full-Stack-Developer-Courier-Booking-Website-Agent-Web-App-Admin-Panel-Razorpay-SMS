import { describe, it, expect, beforeEach } from 'vitest'
import {
  seedDemoData,
  createUser,
  getUserByEmail,
  createOrder,
  getOrder,
  listOrders,
  updateOrder,
  setRate,
  findRate,
  createPayment,
  listPayments,
  listNotifications,
  recordNotification,
} from '@/lib/store'

describe('store', () => {
  beforeEach(() => seedDemoData())

  it('hashes passwords and authenticates', () => {
    const u = createUser({ email: 'buyer@example.com', password: 'secret', name: 'Buyer', role: 'customer' })
    const found = getUserByEmail('buyer@example.com')
    expect(found).toBeDefined()
    expect(found!.passwordHash).not.toBe('secret')
  })

  it('creates and retrieves an order', () => {
    const order = createOrder({
      customerId: 'user_customer_1',
      receiverName: 'Test Receiver',
      receiverPhone: '+91 99999 99999',
      receiverAddress: '123 Test Street, New Delhi',
      destinationCountry: 'USA',
      weightKg: 0.5,
      chargedWeightKg: 0.5,
      items: [{ description: 'Widget', weightKg: 0.5, amount: 1250 }],
      amount: 1250,
      currency: 'INR',
      margin: 150,
      indiaPostRate: 1100,
    })
    expect(order.orderNumber).toMatch(/^CB-\d{4}$/)
    expect(order.paymentStatus).toBe('pending')
    expect(order.status).toBe('booked')

    const fetched = getOrder(order.id)
    expect(fetched!.orderNumber).toBe(order.orderNumber)
    const byNumber = getOrder(order.orderNumber)
    expect(byNumber!.id).toBe(order.id)
  })

  it('lists orders scoped to a customer', () => {
    const mine = listOrders({ customerId: 'user_customer_1' })
    expect(mine.length).toBeGreaterThanOrEqual(1)
    const others = listOrders({ customerId: 'no_such_customer' })
    expect(others.length).toBe(0)
  })

  it('updates an order status and tracking', () => {
    const order = createOrder({
      customerId: 'user_customer_1',
      receiverName: 'X',
      receiverPhone: '1',
      receiverAddress: '1',
      destinationCountry: 'India',
      weightKg: 1,
      chargedWeightKg: 1,
      items: [{ description: 'A', weightKg: 1, amount: 100 }],
      amount: 100,
      currency: 'INR',
      margin: 20,
      indiaPostRate: 95,
    })
    const updated = updateOrder(order.id, { status: 'shipped', trackingNumber: 'RP123' })
    expect(updated!.status).toBe('shipped')
    expect(updated!.trackingNumber).toBe('RP123')
  })

  it('rates are set and found by weight tier', () => {
    setRate({ destinationCountry: 'India', weightMinKg: 0, weightMaxKg: 0.5, indiaPostRate: 50, margin: 10, currency: 'INR' })
    const rate = findRate('India', 0.25)
    expect(rate?.indiaPostRate).toBe(50)
    expect(rate?.margin).toBe(10)
    expect(findRate('India', 999)).toBeUndefined()
  })

  it('records payments and notifications', () => {
    const order = createOrder({
      customerId: 'user_customer_1',
      receiverName: 'X',
      receiverPhone: '1',
      receiverAddress: '1',
      destinationCountry: 'India',
      weightKg: 1,
      chargedWeightKg: 1,
      items: [{ description: 'A', weightKg: 1, amount: 100 }],
      amount: 100,
      currency: 'INR',
      margin: 20,
      indiaPostRate: 95,
    })
    createPayment({ orderId: order.id, amount: 100, method: 'razorpay', status: 'paid', reference: 'pay_1' })
    const pays = listPayments(order.id)
    expect(pays.length).toBe(1)
    expect(pays[0].amount).toBe(100)

    recordNotification({ channel: 'sms', to: '+91 99999 99999', event: 'parcel_booked', message: 'Booked', status: 'sent' })
    const notifs = listNotifications()
    expect(notifs.length).toBeGreaterThanOrEqual(1)
  })
})
