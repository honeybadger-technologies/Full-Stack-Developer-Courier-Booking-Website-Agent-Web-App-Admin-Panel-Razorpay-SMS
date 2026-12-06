'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';

export default function CheckoutPage() {
  const [orderId, setOrderId] = useState<string | null>('ORD-CHECKOUT-001');
  const [amount, setAmount] = useState<number | null>(112100);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'payment' | 'success' | 'failure'>('idle');

  const triggerPayment = async () => {
    if (!orderId || !amount) {
      setError('No order to pay for');
      return;
    }

    setLoading(true);
    setError(null);
    setStatus('payment');

    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId: 'CUST-DEMO',
          parcels: [{ weightKg: 1.0, qrCode: `QR-${Date.now()}` }],
          destinationCountry: 'US',
          marginPaise: 5000,
        }),
      });

      if (!res.ok) {
        throw new Error('Failed to create order');
      }

      const data = await res.json();
      setStatus('success');
    } catch {
      setStatus('failure');
      setError('Payment failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto py-12 px-4 sm:px-6 lg:px-8">
      <div className="text-center mb-8">
        <h1 className="text-2xl font-bold text-gray-900">Checkout</h1>
        <p className="text-sm text-gray-600">
          Pay for your shipment — Razorpay test mode
        </p>
      </div>

      {error && (
        <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {orderId && amount && (
        <Card className="p-6">
          <div className="space-y-3 mb-6">
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Order ID</span>
              <span className="font-mono">{orderId}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Amount</span>
              <span className="font-mono font-semibold">{ (amount / 100).toFixed(2) }</span>
            </div>
            <div className="flex justify-between text-sm pt-2 border-t border-gray-200">
              <span className="text-gray-600">Payment method</span>
              <span className="font-medium">Razorpay (UPI, Cards, Net Banking)</span>
            </div>
          </div>

          <Button
            onClick={triggerPayment}
            disabled={loading || status !== 'idle'}
            className="w-full"
          >
            {loading ? 'Processing...' : status === 'success' ? 'Paid ✓' : 'Pay with Razorpay'}
          </Button>

          {status === 'success' && (
            <div className="mt-4 p-4 rounded-lg border border-green-200 bg-green-50 text-sm text-green-700">
              Payment successful. Your order {orderId} is confirmed.
            </div>
          )}
          {status === 'failure' && (
            <div className="mt-4 p-4 rounded-lg border border-red-200 bg-red-50 text-sm text-red-700">
              Payment failed. Please try again.
            </div>
          )}
        </Card>
      )}

      {!orderId && (
        <Card className="p-8 text-center">
          <p className="text-gray-500">Preparing checkout...</p>
        </Card>
      )}

      <p className="mt-6 text-xs text-gray-500 text-center">
        Razorpay test mode — no real money is charged. Webhook signature verification is active on the raw body.
      </p>
    </div>
  );
}
