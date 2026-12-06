import { describe, it, expect } from 'vitest';
import {
  createRazorpayOrder,
  verifyRazorpaySignature,
  verifyPaymentSignature,
  isTestMode,
  type RazorpayPayment,
} from '../lib/razorpay/client';

describe('Razorpay client (test mode)', () => {
  it('is in test mode with placeholder key', () => {
    expect(isTestMode()).toBe(true);
  });

  it('creates a mock order in test mode', async () => {
    const order = await createRazorpayOrder({
      amountPaise: 59000,
      receipt: 'ORD-DEMO-001',
    });

    expect(order.id).toContain('order_test_');
    expect(order.amount).toBe(59000);
    expect(order.currency).toBe('INR');
    expect(order.status).toBe('created');
    expect(order.receipt).toBe('ORD-DEMO-001');
  });

  it('verifies a valid webhook signature', () => {
    const body = JSON.stringify({ event: 'payment.captured', payload: {} });
    const secret = 'test_webhook_secret';
    const crypto = require('crypto');
    const signature = crypto
      .createHmac('sha256', secret)
      .update(body)
      .digest('hex');

    expect(verifyRazorpaySignature(body, signature, secret)).toBe(true);
  });

  it('rejects an invalid webhook signature', () => {
    const body = JSON.stringify({ event: 'payment.captured' });
    expect(verifyRazorpaySignature(body, 'wrong_signature', 'test_webhook_secret')).toBe(false);
  });

  it('verifies a valid payment signature', () => {
    const payment: RazorpayPayment = {
      razorpay_payment_id: 'pay_test_123',
      razorpay_order_id: 'order_test_456',
      razorpay_signature: '',
    };

    const secret = 'test_webhook_secret';
    const crypto = require('crypto');
    const body = `${payment.razorpay_order_id}|${payment.razorpay_payment_id}`;
    payment.razorpay_signature = crypto.createHmac('sha256', secret).update(body).digest('hex');

    expect(verifyPaymentSignature(payment, secret)).toBe(true);
  });

  it('rejects an invalid payment signature', () => {
    const payment: RazorpayPayment = {
      razorpay_payment_id: 'pay_test_123',
      razorpay_order_id: 'order_test_456',
      razorpay_signature: 'invalid_signature',
    };

    expect(verifyPaymentSignature(payment, 'test_webhook_secret')).toBe(false);
  });
});
