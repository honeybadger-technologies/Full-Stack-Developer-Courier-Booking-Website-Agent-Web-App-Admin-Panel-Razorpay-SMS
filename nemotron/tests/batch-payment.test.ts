import { describe, it, expect, beforeEach, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { POST as recordPayment } from '@/app/api/payments/record/route'
import { signSession } from '@/lib/session'
import { cookies } from 'next/headers'
import { seedDemoData, createOrder, getOrder, listPayments } from '@/lib/store'

vi.mock('next/headers', () => ({ cookies: vi.fn() }))
const mockedCookies = cookies as ReturnType<typeof vi.fn>

function asAdmin() {
  return signSession('user_admin_1', 'admin').then((token) => {
    mockedCookies.mockReturnValue({
      get: (name: string) => (name === 'cb_session' ? { value: token } : undefined),
    })
  })
}

function newOrder(amount: number, over: string) {
  return createOrder({
    customerId: 'user_customer_1', receiverName: 'Bulk Receiver', receiverPhone: '+91 99999 00001',
    receiverAddress: '1 Bulk Street, New Delhi', destinationCountry: 'India',
    weightKg: 1, chargedWeightKg: 1,
    items: [{ description: 'Parcel', weightKg: 1, amount: 0 }],
    amount, currency: 'INR', margin: 20, indiaPostRate: 95,
  })
}

describe('batch payment recording (one reference pays many orders)', () => {
  beforeEach(() => {
    seedDemoData()
    return asAdmin()
  })

  it('one cash payment with a shared reference marks two orders paid and reconciles both', async () => {
    const o1 = newOrder(115, 'CB-TEST-1')
    const o2 = newOrder(170, 'CB-TEST-2')

    const res = await recordPayment(new NextRequest('http://localhost/api/payments/record', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderIds: [o1.id, o2.id], method: 'cash', reference: 'txn_bulk_1' }),
    }))
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.ok).toBe(true)
    expect(json.payments).toHaveLength(2)
    for (const p of json.payments) expect(p.paid).toBe(true)

    // Both orders are marked paid and carry the same reference.
    expect(getOrder(o1.id)!.paymentStatus).toBe('paid')
    expect(getOrder(o2.id)!.paymentStatus).toBe('paid')
    const pays = listPayments()
    const batchPays = pays.filter((p) => p.reference === 'txn_bulk_1')
    expect(batchPays).toHaveLength(2)
    expect(batchPays.map((p) => p.amount).sort((a, b) => a - b)).toEqual([115, 170])
    expect(new Set(batchPays.map((p) => p.orderId))).toEqual(new Set([o1.id, o2.id]))
  })

  it('a single order still records against its amount', async () => {
    const o = newOrder(115, 'CB-TEST-3')
    const res = await recordPayment(new NextRequest('http://localhost/api/payments/record', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId: o.id, method: 'bank_transfer', amount: 115, reference: 'txn_single' }),
    }))
    expect(res.status).toBe(200)
    expect(getOrder(o.id)!.paymentStatus).toBe('paid')
    expect(listPayments(o.id)).toHaveLength(1)
    expect(listPayments(o.id)[0].reference).toBe('txn_single')
  })
})
