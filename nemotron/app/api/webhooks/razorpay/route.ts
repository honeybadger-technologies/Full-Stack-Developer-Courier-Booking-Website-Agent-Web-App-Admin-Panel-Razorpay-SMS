import { NextRequest, NextResponse } from 'next/server';
import { verifyRazorpaySignature } from '@/lib/razorpay/client';

const WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET || 'test_webhook_secret';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const signature = req.headers.get('x-razorpay-signature');
    if (!signature) {
      return NextResponse.json({ error: 'Missing signature header' }, { status: 400 });
    }

    const rawBody = await req.text();

    // Verify signature on the raw body before parsing — critical security control
    if (!verifyRazorpaySignature(rawBody, signature, WEBHOOK_SECRET)) {
      return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
    }

    const payload = JSON.parse(rawBody);
    const event = payload.event;

    // Sandbox mode: acknowledge all events. In production this would
    // update order status based on the event (payment.captured, etc.)
    return NextResponse.json({
      received: true,
      event,
      payload: { order_id: payload.payload?.order?.entity?.id },
    });
  } catch {
    return NextResponse.json({ error: 'Invalid webhook' }, { status: 400 });
  }
}
