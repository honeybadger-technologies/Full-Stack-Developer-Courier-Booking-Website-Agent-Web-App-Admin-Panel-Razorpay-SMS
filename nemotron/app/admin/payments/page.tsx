'use client';

import { useState } from 'react';

interface PaymentRecord {
  id: string;
  orderId: string;
  customerName: string;
  amount: number;
  source: 'bank_transfer' | 'cash';
  reference?: string;
  recordedAt: string;
}

export default function AdminPaymentsPage() {
  const [orderId, setOrderId] = useState('');
  const [amount, setAmount] = useState('');
  const [source, setSource] = useState<'bank_transfer' | 'cash'>('cash');
  const [reference, setReference] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [records, setRecords] = useState<PaymentRecord[]>([]);

  const recordPayment = async () => {
    if (!orderId) {
      setError('Order ID is required');
      return;
    }

    const amt = parseFloat(amount);
    if (!amt || amt <= 0) {
      setError('Amount must be greater than 0');
      return;
    }

    if (source === 'bank_transfer' && !reference) {
      setError('Reference/UPI transaction ID is required for bank transfers');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const record: PaymentRecord = {
        id: `PAY-${Date.now()}`,
        orderId,
        customerName: 'Demo Customer',
        amount: Math.round(amt * 100),
        source,
        reference: source === 'bank_transfer' ? reference : undefined,
        recordedAt: new Date().toISOString(),
      };

      setRecords([record, ...records]);
      setSuccess(
        `Recorded ${source} payment of ₹${amt.toFixed(2)} for order ${orderId}`,
      );
      setOrderId('');
      setAmount('');
      setReference('');
    } catch {
      setError('Failed to record payment. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto p-4 space-y-4">
      <div>
        <h1 className="text-xl font-bold text-gray-900">Record Payment</h1>
        <p className="text-sm text-gray-600">
          Record bank transfer and cash payments for orders
        </p>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-md text-sm text-red-700">
          {error}
        </div>
      )}

      {success && (
        <div className="p-3 bg-green-50 border border-green-200 rounded-md text-sm text-green-700">
          {success}
        </div>
      )}

      <form onSubmit={(e) => { e.preventDefault(); recordPayment(); }} className="space-y-3">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Order ID
          </label>
          <input
            type="text"
            value={orderId}
            onChange={(e) => setOrderId(e.target.value)}
            placeholder="ORD-DEMO-001"
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Amount (₹)
          </label>
          <input
            type="number"
            step="0.01"
            min="0"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="500.00"
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Payment source
          </label>
          <select
            value={source}
            onChange={(e) => setSource(e.target.value as 'bank_transfer' | 'cash')}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          >
            <option value="cash">Cash</option>
            <option value="bank_transfer">Bank transfer</option>
          </select>
        </div>

        {source === 'bank_transfer' && (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Reference / UPI transaction ID
            </label>
            <input
              type="text"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="UTR1234567890"
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full px-4 py-2 bg-blue-600 text-white rounded-md font-medium disabled:opacity-50 disabled:cursor-not-allowed hover:bg-blue-700 transition-colors"
        >
          {loading ? 'Recording...' : 'Record payment'}
        </button>
      </form>

      <div className="mt-4">
        <h2 className="text-lg font-bold text-gray-900 mb-3">Payment records</h2>
        <div className="overflow-hidden rounded-md border border-gray-200">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">ID</th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Order ID</th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Source</th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase text-right">Amount</th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase text-right">Reference</th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Recorded</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {records.map((r) => (
                <tr key={r.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-mono text-xs">{r.id}</td>
                  <td className="px-4 py-3 font-mono">{r.orderId}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                        r.source === 'cash'
                          ? 'bg-blue-100 text-blue-700'
                          : 'bg-green-100 text-green-700'
                      }`}
                    >
                      {r.source.replace('_', ' ')}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right font-mono">
                    {(r.amount / 100).toFixed(2)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs">
                    {r.reference || '—'}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {new Date(r.recordedAt).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <p className="text-xs text-gray-500 text-center">
        Sandbox mode — payments are recorded in memory only. In production this writes to Supabase and reconciles with Razorpay for online payments.
      </p>
    </div>
  );
}
