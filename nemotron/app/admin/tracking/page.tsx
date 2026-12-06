'use client';

import { useState } from 'react';

interface TrackingOrder {
  id: string;
  customerName: string;
  status: string;
  trackingNumber?: string;
  indiaPostTrackingLink?: string;
}

export default function AdminTrackingPage() {
  const [orderId, setOrderId] = useState('');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const orders: Record<string, TrackingOrder> = {
    'ORD-DEMO-001': {
      id: 'ORD-DEMO-001',
      customerName: 'Rahul Sharma',
      status: 'delivered',
      trackingNumber: 'RA987654321IN',
      indiaPostTrackingLink:
        'https://track.indiapost.gov.in/?consignmentNo=RA987654321IN',
    },
    'ORD-DEMO-002': {
      id: 'ORD-DEMO-002',
      customerName: 'Priya Singh',
      status: 'shipped',
      trackingNumber: 'RA112233445IN',
      indiaPostTrackingLink:
        'https://track.indiapost.gov.in/?consignmentNo=RA112233445IN',
    },
    'ORD-PICKUP-001': {
      id: 'ORD-PICKUP-001',
      customerName: 'Amit Patel',
      status: 'picked_up',
    },
    'ORD-PICKUP-002': {
      id: 'ORD-PICKUP-002',
      customerName: 'Sneha Reddy',
      status: 'booked',
    },
  };

  const validStatuses = [
    'quoted',
    'booked',
    'picked_up',
    'shipped',
    'delivered',
  ] as const;

  const submit = async () => {
    if (!orderId) {
      setError('Order ID is required');
      return;
    }

    const order = orders[orderId];
    if (!order) {
      setError(`Order ${orderId} not found`);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      // Sandbox: simulate updating tracking number and status
      const updates: string[] = [];
      if (trackingNumber) {
        updates.push(`tracking number ${trackingNumber}`);
      }
      if (status && validStatuses.includes(status as any)) {
        updates.push(`status ${status.replace('_', ' ')}`);
      }

      setSuccess(
        updates.length > 0
          ? `Order ${orderId} updated: ${updates.join(', ')}. Customer notified via SMS/email.`
          : `Order ${orderId} found. No changes made.`,
      );
    } catch {
      setError('Failed to update tracking. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto p-4 space-y-4">
      <div>
        <h1 className="text-xl font-bold text-gray-900">Tracking Numbers</h1>
        <p className="text-sm text-gray-600">
          Enter India Post tracking number and update order status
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

      <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="space-y-3">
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
            India Post tracking number
          </label>
          <input
            type="text"
            value={trackingNumber}
            onChange={(e) => setTrackingNumber(e.target.value)}
            placeholder="RA123456789IN"
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Status
          </label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          >
            <option value="">— No status change —</option>
            {validStatuses.map((s) => (
              <option key={s} value={s}>
                {s.replace('_', ' ')}
              </option>
            ))}
          </select>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full px-4 py-2 bg-blue-600 text-white rounded-md font-medium disabled:opacity-50 disabled:cursor-not-allowed hover:bg-blue-700 transition-colors"
        >
          {loading ? 'Updating...' : 'Update tracking & status'}
        </button>
      </form>

      <div className="mt-4 p-3 bg-gray-50 border border-gray-200 rounded-md">
        <h3 className="text-xs font-bold text-gray-500 uppercase mb-2">Demo orders</h3>
        <ul className="text-xs text-gray-600 space-y-1">
          {Object.entries(orders).map(([id, o]) => (
            <li key={id} className="flex justify-between">
              <span className="font-mono">{id}</span>
              <span>{o.customerName} — {o.status.replace('_', ' ')}</span>
              {o.trackingNumber && (
                <span className="text-[10px] text-gray-400 font-mono">
                  {o.trackingNumber}
                </span>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
