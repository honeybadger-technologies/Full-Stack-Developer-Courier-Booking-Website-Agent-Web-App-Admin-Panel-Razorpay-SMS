'use client';

import { useEffect, useState } from 'react';

interface Order {
  id: string;
  status: string;
  totalPaise: number;
  destinationCountry: string;
  createdAt: string;
  trackingNumber?: string;
}

export default function DashboardPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // In production this fetches the customer's orders from Supabase.
    // Sandbox mode: return demo data.
    setOrders([
      {
        id: 'ORD-DEMO-001',
        status: 'delivered',
        totalPaise: 165200,
        destinationCountry: 'US',
        createdAt: '2026-11-25T10:00:00Z',
        trackingNumber: 'RA987654321IN',
      },
      {
        id: 'ORD-DEMO-002',
        status: 'shipped',
        totalPaise: 59000,
        destinationCountry: 'GB',
        createdAt: '2026-11-28T14:30:00Z',
        trackingNumber: 'RA112233445IN',
      },
      {
        id: 'ORD-DEMO-003',
        status: 'picked_up',
        totalPaise: 14160,
        destinationCountry: 'IN',
        createdAt: '2026-12-01T09:15:00Z',
      },
    ]);
    setLoading(false);
  }, []);

  return (
    <div className="max-w-2xl mx-auto p-4 space-y-4">
      <div className="flex justify-between items-start">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Dashboard</h1>
          <p className="text-sm text-gray-600">
            Your bookings and tracking
          </p>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-md text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <div className="p-4 bg-gray-50 border border-gray-200 rounded-md">
          <p className="text-xs text-gray-500 uppercase font-semibold">Total orders</p>
          <p className="text-2xl font-bold">{orders.length}</p>
        </div>
        <div className="p-4 bg-gray-50 border border-gray-200 rounded-md">
          <p className="text-xs text-gray-500 uppercase font-semibold">Delivered</p>
          <p className="text-2xl font-bold text-green-600">
            {orders.filter((o) => o.status === 'delivered').length}
          </p>
        </div>
        <div className="p-4 bg-gray-50 border border-gray-200 rounded-md">
          <p className="text-xs text-gray-500 uppercase font-semibold">In transit</p>
          <p className="text-2xl font-bold text-blue-600">
            {orders.filter(
              (o) => o.status === 'shipped' || o.status === 'picked_up',
            ).length}
          </p>
        </div>
      </div>

      <div>
        <h2 className="text-lg font-bold text-gray-900 mb-3">Your orders</h2>
        {loading ? (
          <p className="text-gray-500">Loading orders...</p>
        ) : orders.length === 0 ? (
          <p className="text-gray-500">No orders yet. <a href="/book">Book your first shipment</a>.</p>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-gray-200">
                <th className="pb-2 text-xs font-semibold text-gray-500">Order ID</th>
                <th className="pb-2 text-xs font-semibold text-gray-500">Destination</th>
                <th className="pb-2 text-xs font-semibold text-gray-500">Amount</th>
                <th className="pb-2 text-xs font-semibold text-gray-500">Status</th>
                <th className="pb-2 text-xs font-semibold text-gray-500">Date</th>
                <th className="pb-2 text-xs font-semibold text-gray-500">Tracking</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => (
                <tr key={order.id} className="border-b border-gray-100 hover:bg-gray-50">
                  <td className="py-3 font-mono text-sm">{order.id}</td>
                  <td className="py-3 text-sm">{order.destinationCountry}</td>
                  <td className="py-3 text-sm font-mono">
                    {(order.totalPaise / 100).toFixed(2)}
                  </td>
                  <td className="py-3 text-sm">
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                        order.status === 'delivered'
                          ? 'bg-green-100 text-green-700'
                          : order.status === 'shipped'
                            ? 'bg-blue-100 text-blue-700'
                            : order.status === 'picked_up'
                              ? 'bg-yellow-100 text-yellow-700'
                              : 'bg-gray-100 text-gray-700'
                      }`}
                    >
                      {order.status.replace('_', ' ')}
                    </span>
                  </td>
                  <td className="py-3 text-sm">{new Date(order.createdAt).toLocaleDateString()}</td>
                  <td className="py-3 text-sm">
                    {order.trackingNumber ? (
                      <span className="font-mono">{order.trackingNumber}</span>
                    ) : (
                      <span className="text-gray-400">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
