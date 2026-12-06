// Razorpay client — sandbox/test mode only.
// HMAC-SHA256 signature verification on the raw body before parsing.

import crypto from 'crypto';

export interface RazorpayOrder {
  id: string;
  amount: number; // in paise
  currency: string;
  receipt: string;
  status: string;
}

export interface RazorpayPayment {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

const RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || 'rzp_test_placeholder';
const RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || 'test_secret_placeholder';

export function isTestMode(): boolean {
  return RAZORPAY_KEY_ID.startsWith('rzp_test_');
}

// Create a Razorpay order. In test mode this is a mock; in production
// it calls https://api.razorpay.com/v1/orders.
export async function createRazorpayOrder({
  amountPaise,
  receipt,
  currency = 'INR',
}: {
  amountPaise: number;
  receipt: string;
  currency?: string;
}): Promise<RazorpayOrder> {
  if (isTestMode()) {
    return {
      id: `order_test_${Date.now()}`,
      amount: amountPaise,
      currency,
      receipt,
      status: 'created',
    };
  }

  const res = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`).toString('base64')}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ amount: amountPaise, currency, receipt }),
  });

  if (!res.ok) {
    throw new Error(`Razorpay order creation failed: ${res.status}`);
  }

  return res.json();
}

// Verify Razorpay webhook signature. The signature is an HMAC-SHA256
// of the raw body using the webhook secret.
export function verifyRazorpaySignature(
  rawBody: string | Buffer,
  signature: string,
  webhookSecret: string,
): boolean {
  const expected = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBody)
    .digest('hex');

  const expectedBuf = Buffer.from(expected);
  const sigBuf = Buffer.from(signature);

  // Length mismatch → cannot be equal; avoid timingSafeEqual throwing
  if (expectedBuf.length !== sigBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, sigBuf);
}

// Verify payment signature (razorpay_payment_id + razorpay_order_id + razorpay_signature).
export function verifyPaymentSignature(
  payment: RazorpayPayment,
  webhookSecret: string,
): boolean {
  const body = `${payment.razorpay_order_id}|${payment.razorpay_payment_id}`;
  const expected = crypto
    .createHmac('sha256', webhookSecret)
    .update(body)
    .digest('hex');

  const expectedBuf = Buffer.from(expected);
  const sigBuf = Buffer.from(payment.razorpay_signature);

  // Length mismatch → cannot be equal; avoid timingSafeEqual throwing
  if (expectedBuf.length !== sigBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, sigBuf);
}

export { RAZORPAY_KEY_ID };
