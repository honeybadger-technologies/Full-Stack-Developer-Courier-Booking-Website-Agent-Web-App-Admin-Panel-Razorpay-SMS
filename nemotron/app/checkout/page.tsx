'use client';

import { useEffect, useState } from 'react';

export default function CheckoutPage() {
  const [orderId, setOrderId] = useState<string | null>(null);
  const [amount, setAmount] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'payment' | 'success' | 'failure'>('idle');

  useEffect(() => {
    // In production this reads the order from URL params or context.
    // Sandbox mode: simulate an order ready for payment.
    setOrderId('ORD-CHECKOUT-001');
    setAmount(112100); // ₹1,121.00
  }, []);

  const triggerPayment = async () => {
    if (!orderId || !amount) {
      setError('No order to pay for');
      return;
    }

    setLoading(true);
    setError(null);
    setStatus('payment');

    try {
      // Step 1: Create a Razorpay order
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

      // Step 2: In test mode, simulate Razorpay checkout
      // In production, this would open the Razorpay checkout modal:
      // const rzp = new Razorpay(options); rzp.open();
      setStatus('success');
    } catch {
      setStatus('failure');
      setError('Payment failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto p-4 space-y-4">
      <div>
        <h1 className="text-xl font-bold text-gray-900">Checkout</h1>
        <p className="text-sm text-gray-600">
          Pay for your shipment — Razorpay test mode
        </p>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-md text-sm text-red-700">
          {error}
        </div>
      )}

      {orderId && amount && (
        <div className="p-4 bg-gray-50 border border-gray-200 rounded-md">
          <div className="flex justify-between text-sm mb-2">
            <span className="text-gray-600">Order ID</span>
            <span className="font-mono">{orderId}</span>
          </div>
          <div className="flex justify-between text-sm mb-2">
            <span className="text-gray-600">Amount</span>
            <span className="font-mono font-semibold">{ (amount / 100).toFixed(2) }</span>
          </div>
          <div className="flex justify-between text-sm mb-4 pt-2 border-t border-gray-200">
            <span className="text-gray-600">Payment method</span>
            <span className="font-medium">Razorpay (UPI, Cards, Net Banking)</span>
          </div>

          <button
            onClick={triggerPayment}
            disabled={loading || status !== 'idle'}
            className="w-full px-4 py-2 bg-blue-600 text-white rounded-md font-medium disabled:opacity-50 disabled:cursor-not-allowed hover:bg-blue-700 transition-colors"
          >
            {loading ? 'Processing...' : status === 'success' ? 'Paid ✓' : 'Pay with Razorpay'}
          </button>

          {status === 'success' && (
            <div className="mt-3 p-3 bg-green-50 border border-green-200 rounded-md text-sm text-green-700">
              Payment successful. Your order {orderId} is confirmed.
            </div>
          )}
          {status === 'failure' && (
            <div className="mt-3 p-3 bg-red-50 border border-red-200 rounded-md text-sm text-red-700">
              Payment failed. Please try again.
            </div>
          )}
        </div>
      )}

      {!orderId && (
        <div className="p-3 bg-gray-50 rounded-md text-sm text-gray-600">
          Preparing checkout...
        </div>
      )}

      <p className="text-xs text-gray-500 text-center">
        Razorpay test mode — no real money is charged. Webhook signature
        verification is active on the raw body.
      </p>
    </div>
  );
}
