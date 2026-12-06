'use client';

import { useEffect, useState } from 'react';

interface Stats {
  totalOrders: number;
  totalCustomers: number;
  totalAgents: number;
  totalPayments: number;
  pendingPickups: number;
  deliveredToday: number;
}

interface RecentOrder {
  id: string;
  customerName: string;
  status: string;
  amount: number;
}

export default function AdminDashboardPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [recentOrders, setRecentOrders] = useState<RecentOrder[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Sandbox demo data. In production this fetches from Supabase.
    setStats({
      totalOrders: 142,
      totalCustomers: 89,
      totalAgents: 12,
      totalPayments: 874500,
      pendingPickups: 7,
      deliveredToday: 23,
    });

    setRecentOrders([
      { id: 'ORD-DEMO-001', customerName: 'Rahul Sharma', status: 'delivered', amount: 112100 },
      { id: 'ORD-DEMO-002', customerName: 'Priya Singh', status: 'shipped', amount: 59000 },
      { id: 'ORD-PICKUP-001', customerName: 'Amit Patel', status: 'picked_up', amount: 84600 },
      { id: 'ORD-PICKUP-002', customerName: 'Sneha Reddy', status: 'booked', amount: 45000 },
    ]);
    setLoading(false);
  }, []);

  return (
    <div className="max-w-6xl mx-auto p-4 space-y-4">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Admin Dashboard</h1>
          <p className="text-sm text-gray-600">
            Orders, customers, agents and payments
          </p>
        </div>
      </div>

      {loading ? (
        <p className="text-gray-500">Loading dashboard...</p>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <div className="p-4 bg-gray-50 border border-gray-200 rounded-md">
              <p className="text-xs font-semibold text-gray-500 uppercase">Total orders</p>
              <p className="text-2xl font-bold">{stats?.totalOrders}</p>
            </div>
            <div className="p-4 bg-gray-50 border border-gray-200 rounded-md">
              <p className="text-xs font-semibold text-gray-500 uppercase">Total customers</p>
              <p className="text-2xl font-bold">{stats?.totalCustomers}</p>
            </div>
            <div className="p-4 bg-gray-50 border border-gray-200 rounded-md">
              <p className="text-xs font-semibold text-gray-500 uppercase">Total agents</p>
              <p className="text-2xl font-bold">{stats?.totalAgents}</p>
            </div>
            <div className="p-4 bg-gray-50 border border-gray-200 rounded-md">
              <p className="text-xs font-semibold text-gray-500 uppercase">Total payments</p>
              <p className="text-2xl font-bold text-blue-600">
                ₹{(stats?.totalPayments ?? 0) / 100}
              </p>
            </div>
            <div className="p-4 bg-gray-50 border border-gray-200 rounded-md">
              <p className="text-xs font-semibold text-gray-500 uppercase">Pending pickups</p>
              <p className="text-2xl font-bold text-yellow-600">
                {stats?.pendingPickups}
              </p>
            </div>
            <div className="p-4 bg-gray-50 border border-gray-200 rounded-md">
              <p className="text-xs font-semibold text-gray-500 uppercase">Delivered today</p>
              <p className="text-2xl font-bold text-green-600">
                {stats?.deliveredToday}
              </p>
            </div>
          </div>

          <div className="mt-4">
            <h2 className="text-lg font-bold text-gray-900 mb-3">Recent orders</h2>
            <div className="overflow-hidden rounded-md border border-gray-200">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200">
                    <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Order ID</th>
                    <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Customer</th>
                    <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Status</th>
                    <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {recentOrders.map((o) => (
                    <tr key={o.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 font-mono">{o.id}</td>
                      <td className="px-4 py-3">{o.customerName}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                            o.status === 'delivered'
                              ? 'bg-green-100 text-green-700'
                              : o.status === 'shipped'
                                ? 'bg-blue-100 text-blue-700'
                                : o.status === 'picked_up'
                                  ? 'bg-yellow-100 text-yellow-700'
                                  : 'bg-gray-100 text-gray-700'
                          }`}
                        >
                          {o.status.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono">
                        {(o.amount / 100).toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4 mt-4">
            <a
              href="/admin/orders"
              className="p-4 border border-gray-200 rounded-md hover:bg-gray-50 transition-colors"
            >
              <h3 className="text-sm font-bold text-gray-900 mb-1">Orders</h3>
              <p className="text-xs text-gray-500">View and manage all orders</p>
            </a>
            <a
              href="/admin/customers"
              className="p-4 border border-gray-200 rounded-md hover:bg-gray-50 transition-colors"
            >
              <h3 className="text-sm font-bold text-gray-900 mb-1">Customers</h3>
              <p className="text-xs text-gray-500">Manage customer accounts</p>
            </a>
            <a
              href="/admin/agents"
              className="p-4 border border-gray-200 rounded-md hover:bg-gray-50 transition-colors"
            >
              <h3 className="text-sm font-bold text-gray-900 mb-1">Agents</h3>
              <p className="text-xs text-gray-500">Manage pickup agents</p>
            </a>
            <a
              href="/admin/payments"
              className="p-4 border border-gray-200 rounded-md hover:bg-gray-50 transition-colors"
            >
              <h3 className="text-sm font-bold text-gray-900 mb-1">Payments</h3>
              <p className="text-xs text-gray-500">Record bank transfer & cash</p>
            </a>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4 mt-4">
            <a
              href="/admin/rates"
              className="p-4 border border-gray-200 rounded-md hover:bg-gray-50 transition-colors"
            >
              <h3 className="text-sm font-bold text-gray-900 mb-1">Rate tables</h3>
              <p className="text-xs text-gray-500">India Post rates + margin</p>
            </a>
            <a
              href="/admin/stickers"
              className="p-4 border border-gray-200 rounded-md hover:bg-gray-50 transition-colors"
            >
              <h3 className="text-sm font-bold text-gray-900 mb-1">Print stickers</h3>
              <p className="text-xs text-gray-500">A6 labels with QR</p>
            </a>
            <a
              href="/admin/documents"
              className="p-4 border border-gray-200 rounded-md hover:bg-gray-50 transition-colors"
            >
              <h3 className="text-sm font-bold text-gray-900 mb-1">Customs & GST PDFs</h3>
              <p className="text-xs text-gray-500">CN22/CN23 + GST invoices</p>
            </a>
            <a
              href="/admin/tracking"
              className="p-4 border border-gray-200 rounded-md hover:bg-gray-50 transition-colors"
            >
              <h3 className="text-sm font-bold text-gray-900 mb-1">Tracking numbers</h3>
              <p className="text-xs text-gray-500">India Post tracking + status</p>
            </a>
          </div>
        </>
      )}
    </div>
  );
}
