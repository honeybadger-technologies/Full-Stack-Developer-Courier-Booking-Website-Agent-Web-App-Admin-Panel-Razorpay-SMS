'use client'

import { useEffect, useState } from 'react'
import { type Order, type Notification } from '@/lib/store'

type Stats = {
  total: number
  booked: number
  pickedUp: number
  shipped: number
  delivered: number
  revenue: number
  notifications: number
}

export default function AdminDashboardPage() {
  const [stats, setStats] = useState<Stats | null>(null)
  const [recent, setRecent] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let mounted = true
    Promise.all([
      fetch('/api/orders').then((r) => r.json()),
      fetch('/api/notifications').then((r) => r.json()),
    ])
      .then(([orders, notifications]: [Order[], Notification[]]) => {
        if (!mounted) return
        const list = Array.isArray(orders) ? orders : []
        setRecent(list.slice(0, 10))
        setStats({
          total: list.length,
          booked: list.filter((o) => o.status === 'booked').length,
          pickedUp: list.filter((o) => o.status === 'picked_up').length,
          shipped: list.filter((o) => o.status === 'shipped').length,
          delivered: list.filter((o) => o.status === 'delivered').length,
          revenue: list.reduce((s, o) => s + (o.amount || 0), 0),
          notifications: Array.isArray(notifications) ? notifications.length : 0,
        })
        setLoading(false)
      })
      .catch(() => setLoading(false))
    return () => { mounted = false }
  }, [])

  if (loading) return <div className="max-w-4xl mx-auto px-4 py-8">Loading...</div>

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <h2 className="text-xl font-bold text-gray-900 mb-6">Admin dashboard</h2>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        {[
          ['Total orders', stats?.total || 0],
          ['Booked', stats?.booked || 0],
          ['Picked up', stats?.pickedUp || 0],
          ['Shipped', stats?.shipped || 0],
          ['Delivered', stats?.delivered || 0],
          ['Revenue', `₹${stats?.revenue || 0}`],
          ['Notifications sent', stats?.notifications || 0],
        ].map(([label, value], i) => (
          <div key={i} className="card p-4">
            <p className="text-sm text-gray-500">{label}</p>
            <p className="text-2xl font-bold">{value}</p>
          </div>
        ))}
      </div>
      <div className="card">
        <h3 className="font-semibold mb-4">Recent orders</h3>
        {recent.length === 0 ? (
          <p className="text-gray-600">No orders yet.</p>
        ) : (
          <table>
            <thead>
              <tr><th>Order</th><th>Customer</th><th>Destination</th><th>Amount</th><th>Status</th><th>Action</th></tr>
            </thead>
            <tbody>
              {recent.map((o) => (
                <tr key={o.id}>
                  <td className="font-mono">{o.orderNumber}</td>
                  <td>{o.receiverName}</td>
                  <td>{o.destinationCountry}</td>
                  <td>{o.amount || 0}</td>
                  <td>{o.status}</td>
                  <td><a href={`/admin/orders/${o.orderNumber}`} className="text-sm text-brand-600 underline">View</a></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
