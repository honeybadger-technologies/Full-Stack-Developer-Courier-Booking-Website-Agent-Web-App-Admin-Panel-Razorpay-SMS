import { describe, it, expect } from 'vitest'
import { mockRazorpayAdapter } from '@/lib/payments'

describe('mock Razorpay adapter', () => {
  it('creates an order and verifies a test payment', async () => {
    const adapter = mockRazorpayAdapter()
    expect(adapter.mode).toBe('test')
    const order = await adapter.createOrder({ amount: 11500, currency: 'INR', receipt: 'rcb_1' })
    expect(order.amount).toBe(11500)
    expect(order.status).toBe('created')
    const ok = await adapter.verifyPayment({
      razorpayOrderId: order.id,
      razorpayPaymentId: 'pay_test_123',
      razorpaySignature: 'sig',
    })
    expect(ok).toBe(true)
    const refund = await adapter.refund({ paymentId: 'pay_test_123', amount: 11500 })
    expect(refund.status).toBe('processed')
  })
})
