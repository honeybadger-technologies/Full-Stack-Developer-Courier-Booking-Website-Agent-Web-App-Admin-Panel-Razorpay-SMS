'use client'

import { useEffect, useState } from 'react'
import { type Order, type OrderStatus } from '@/lib/store'

const STATUS_OPTIONS = ['booked', 'picked_up', 'handed_to_office', 'shipped', 'delivered', 'cancelled']

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<Order[]>([])
  const [filter, setFilter] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let mounted = true
    fetch('/api/orders')
      .then((r) => r.json())
      .then((data) => {
        if (!mounted) return
        setOrders(Array.isArray(data) ? data : [])
        setLoading(false)
      })
      .catch(() => setLoading(false))
    return () => { mounted = false }
  }, [])

  const shown = orders.filter((o) =>
    !filter || o.orderNumber.toLowerCase().includes(filter.toLowerCase()) || o.receiverName.toLowerCase().includes(filter.toLowerCase())
  )

  const updateStatus = async (id: string, status: string) => {
    await fetch('/api/orders', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status }),
    })
    setOrders(orders.map((o) => (o.id === id ? { ...o, status: status as OrderStatus } : o)))
  }

  if (loading) return <div className="max-w-6xl mx-auto px-4 py-8">Loading orders...</div>

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-bold text-gray-900">Orders</h2>
        <input
          className="input w-64"
          placeholder="Search order ID or receiver name"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
      </div>
      <div className="card overflow-auto">
        <table>
          <thead>
            <tr>
              <th>Order</th><th>Receiver</th><th>Destination</th><th>Weight</th><th>Amount</th><th>Payment</th><th>Status</th><th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((o) => (
              <tr key={o.id}>
                <td className="font-mono">{o.orderNumber}</td>
                <td>{o.receiverName}</td>
                <td>{o.destinationCountry}</td>
                <td>{o.weightKg} kg</td>
                <td>{o.amount || 0}</td>
                <td>{o.paymentStatus}</td>
                <td>
                  <select
                    value={o.status}
                    onChange={(e) => updateStatus(o.id, e.target.value)}
                    className="input w-32 text-xs"
                  >
                    {STATUS_OPTIONS.map((s) => (
                      <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
                    ))}
                  </select>
                </td>
                <td>
                  <a href={`/admin/orders/${o.orderNumber}`} className="text-sm text-brand-600 underline">Details</a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
