'use client';

import { useEffect, useState } from 'react';

interface OrderRow {
  id: string;
  customerName: string;
  customerPhone: string;
  destinationCountry: string;
  weightKg: number;
  status: string;
  amount: number;
  paymentSource: string;
  createdAt: string;
}

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');

  useEffect(() => {
    // Sandbox demo data. In production this fetches from Supabase.
    setOrders([
      {
        id: 'ORD-DEMO-001',
        customerName: 'Rahul Sharma',
        customerPhone: '+91 98765 43210',
        destinationCountry: 'US',
        weightKg: 1.0,
        status: 'delivered',
        amount: 112100,
        paymentSource: 'online',
        createdAt: '2026-11-25T10:00:00Z',
      },
      {
        id: 'ORD-DEMO-002',
        customerName: 'Priya Singh',
        customerPhone: '+91 91234 56789',
        destinationCountry: 'GB',
        weightKg: 0.5,
        status: 'shipped',
        amount: 59000,
        paymentSource: 'online',
        createdAt: '2026-11-28T14:30:00Z',
      },
      {
        id: 'ORD-PICKUP-001',
        customerName: 'Amit Patel',
        customerPhone: '+91 99887 76655',
        destinationCountry: 'IN',
        weightKg: 1.5,
        status: 'picked_up',
        amount: 84600,
        paymentSource: 'online',
        createdAt: '2026-12-01T09:15:00Z',
      },
      {
        id: 'ORD-PICKUP-002',
        customerName: 'Sneha Reddy',
        customerPhone: '+91 90123 45678',
        destinationCountry: 'IN',
        weightKg: 2.0,
        status: 'booked',
        amount: 101600,
        paymentSource: 'cash',
        createdAt: '2026-12-02T11:00:00Z',
      },
      {
        id: 'ORD-PICKUP-003',
        customerName: 'Vikram Joshi',
        customerPhone: '+91 98765 01234',
        destinationCountry: 'AE',
        weightKg: 0.8,
        status: 'quoted',
        amount: 48600,
        paymentSource: 'pending',
        createdAt: '2026-12-03T16:45:00Z',
      },
    ]);
    setLoading(false);
  }, []);

  const filtered = statusFilter === 'all'
    ? orders
    : orders.filter((o) => o.status === statusFilter);

  return (
    <div className="max-w-6xl mx-auto p-4 space-y-4">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Orders</h1>
          <p className="text-sm text-gray-600">
            All orders across customers
          </p>
        </div>
      </div>

      <div className="flex gap-2 mb-3">
        <button
          onClick={() => setStatusFilter('all')}
          className={`px-3 py-1 border rounded-md text-xs font-medium transition-colors ${
            statusFilter === 'all'
              ? 'bg-blue-100 text-blue-700 border-blue-200'
              : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
          }`}
        >
          All ({orders.length})
        </button>
        {['quoted', 'booked', 'picked_up', 'shipped', 'delivered'].map((s) => (
          <button
            key={s}
            onClick={() => setStatusFilter(s)}
            className={`px-3 py-1 border rounded-md text-xs font-medium transition-colors ${
              statusFilter === s
                ? 'bg-blue-100 text-blue-700 border-blue-200'
                : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
            }`}
          >
            {s.replace('_', ' ')} ({filtered.filter((o) => o.status === s).length})
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-gray-500">Loading orders...</p>
      ) : filtered.length === 0 ? (
        <div className="p-8 bg-gray-50 border border-gray-200 rounded-md text-center">
          <p className="text-gray-500">No orders found.</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-md border border-gray-200">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Order ID</th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Customer</th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Destination</th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Weight</th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Status</th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase text-right">Amount</th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase text-right">Payment</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtered.map((o) => (
                <tr key={o.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-mono">{o.id}</td>
                  <td className="px-4 py-3">{o.customerName}</td>
                  <td className="px-4 py-3">{o.destinationCountry}</td>
                  <td className="px-4 py-3 font-mono">{o.weightKg} kg</td>
                  <td className="px-4 py-3">
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                        o.status === 'delivered'
                          ? 'bg-green-100 text-green-700'
                          : o.status === 'shipped'
                            ? 'bg-blue-100 text-blue-700'
                            : o.status === 'picked_up'
                              ? 'bg-yellow-100 text-yellow-700'
                              : o.status === 'booked'
                                ? 'bg-indigo-100 text-indigo-700'
                                : 'bg-gray-100 text-gray-700'
                      }`}
                    >
                      {o.status.replace('_', ' ')}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right font-mono">
                    {(o.amount / 100).toFixed(2)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs ${
                        o.paymentSource === 'online'
                          ? 'bg-green-100 text-green-700'
                          : o.paymentSource === 'cash'
                            ? 'bg-blue-100 text-blue-700'
                            : 'bg-gray-100 text-gray-700'
                      }`}
                    >
                      {o.paymentSource.replace('_', ' ')}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
