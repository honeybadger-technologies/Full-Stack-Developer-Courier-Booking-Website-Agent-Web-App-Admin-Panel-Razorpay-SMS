'use client';

import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';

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

  useEffect(() => {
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
    <div className="space-y-8">
      <div className="flex justify-between items-start">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
          <p className="text-sm text-gray-600">Your bookings and tracking</p>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <StatCard title="Total orders" value={orders.length} />
        <StatCard
          title="Delivered"
          value={orders.filter((o) => o.status === 'delivered').length}
          variant="success"
        />
        <StatCard
          title="In transit"
          value={orders.filter((o) => o.status === 'shipped' || o.status === 'picked_up').length}
          variant="info"
        />
      </div>

      <div>
        <h2 className="text-lg font-bold text-gray-900 mb-3">Your orders</h2>
        {loading ? (
          <p className="text-gray-500">Loading orders...</p>
        ) : orders.length === 0 ? (
          <Card className="p-8 text-center">
            <p className="text-gray-500">No orders yet.</p>
            <p className="text-sm text-gray-600 mt-2">
              <a href="/book" className="text-blue-600 hover:underline font-medium">
                Book your first shipment
              </a>
            </p>
          </Card>
        ) : (
          <div className="overflow-hidden rounded-lg border border-gray-200">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200">
                  <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Order ID</th>
                  <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Destination</th>
                  <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Amount</th>
                  <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Status</th>
                  <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Date</th>
                  <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Tracking</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {orders.map((order) => (
                  <tr key={order.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-mono">{order.id}</td>
                    <td className="px-4 py-3">{order.destinationCountry}</td>
                    <td className="px-4 py-3 font-mono">
                      {(order.totalPaise / 100).toFixed(2)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        variant={
                          order.status === 'delivered'
                            ? 'success'
                            : order.status === 'shipped'
                              ? 'info'
                              : order.status === 'picked_up'
                                ? 'warning'
                                : 'default'
                        }
                      >
                        {order.status.replace('_', ' ')}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      {new Date(order.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">
                      {order.trackingNumber || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function StatCard({ title, value, variant }: { title: string; value: number; variant?: 'success' | 'info' | 'default' }) {
  const colors = {
    success: 'bg-green-50 border-green-200 text-green-700',
    info: 'bg-blue-50 border-blue-200 text-blue-700',
    default: 'bg-gray-50 border-gray-200 text-gray-700',
  };

  return (
    <Card className={`p-4 border ${colors[variant || 'default']}`}>
      <p className="text-xs font-semibold text-gray-500 uppercase">{title}</p>
      <p className="text-2xl font-bold">{value}</p>
    </Card>
  );
}
