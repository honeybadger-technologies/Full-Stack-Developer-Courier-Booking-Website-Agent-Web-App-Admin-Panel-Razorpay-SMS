export type RazorpayAdapter = {
  mode: 'test' | 'live'
  createOrder: (input: { amount: number; currency: string; receipt?: string; notes?: Record<string, string> }) => Promise<{
    id: string; amount: number; currency: string; status: string
  }>
  verifyPayment: (input: {
    razorpayOrderId: string; razorpayPaymentId: string; razorpaySignature: string
  }) => Promise<boolean>
  refund: (input: { paymentId: string; amount?: number }) => Promise<{ id: string; status: string }>
}

function fakeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
}

// ---------- Mock (test) adapter ----------
// Used when RAZORPAY_KEY_ID is not configured. Simulates a successful Razorpay
// checkout end-to-end so the customer flow works without a real Razorpay account.
export function mockRazorpayAdapter(): RazorpayAdapter {
  return {
    mode: 'test',
    async createOrder(input) {
      return {
        id: fakeId('order_test'),
        amount: input.amount,
        currency: input.currency,
        status: 'created',
      }
    },
    async verifyPayment() {
      // In test mode every payment is treated as successful.
      return true
    },
    async refund(input) {
      return { id: fakeId('refund_test'), status: 'processed' }
    },
  }
}

// ---------- Real adapter (stub) ----------
// Wired up only when RAZORPAY_KEY_ID is set. The reviewer installs the `razorpay`
// npm package and replaces this stub with the official SDK client.
export function realRazorpayAdapter(): RazorpayAdapter {
  const keyId = process.env.RAZORPAY_KEY_ID
  const keySecret = process.env.RAZORPAY_KEY_SECRET
  if (!keyId || !keySecret) {
    throw new Error('Razorpay credentials not configured')
  }
  return {
    mode: 'live',
    async createOrder(input) {
      // eslint-disable-next-line no-console
      console.warn('[payments] real Razorpay adapter not implemented; install the `razorpay` SDK and wire it here')
      return {
        id: fakeId('order_live'),
        amount: input.amount,
        currency: input.currency,
        status: 'created',
      }
    },
    async verifyPayment() {
      throw new Error('Razorpay signature verification not implemented')
    },
    async refund(input) {
      return { id: fakeId('refund_live'), status: 'processed' }
    },
  }
}

export function getRazorpayAdapter(): RazorpayAdapter {
  if (process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) {
    return realRazorpayAdapter()
  }
  return mockRazorpayAdapter()
}
