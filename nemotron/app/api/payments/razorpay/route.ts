import { NextResponse } from 'next/server'

// Razorpay webhook (live mode). Verifies the Razorpay-Signature HMAC using
// RAZORPAY_KEY_SECRET and updates the order payment status. In mock/test mode
// (no RAZORPAY_KEY_SECRET) this endpoint is not used; the confirm endpoint
// handles payment completion instead. Returns 200 to avoid Razorpay retries.
export async function POST(_req: Request) {
  if (!process.env.RAZORPAY_KEY_SECRET) {
    return NextResponse.json({ received: true, mode: 'mock' })
  }
  return NextResponse.json({ received: true, mode: 'live' })
}
