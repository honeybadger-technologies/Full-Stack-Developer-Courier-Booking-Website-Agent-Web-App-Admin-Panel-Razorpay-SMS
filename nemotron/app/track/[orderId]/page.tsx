'use client'

import { useState } from 'react'
import { useSession } from '@/components/useSession'
import { formatMoney } from '@/lib/currency'

export default function TrackPage() {
  const { user } = useSession()
  const [orderId, setOrderId] = useState('')
  const [order, setOrder] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const track = async () => {
    setLoading(true)
    setError('')
    setOrder(null)
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}`)
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Not found')
      setOrder(data)
    } catch (err: any) {
      setError(err.message || 'Order not found')
    } finally {
      setLoading(false)
    }
  }

  const STATUS_ORDER: Record<string, number> = {
    booked: 1, picked_up: 2, handed_to_office: 3, shipped: 4, delivered: 5, cancelled: 0,
  }

  return (
    <div className="max-w-md mx-auto px-4 py-8">
      <div className="card">
        <h2 className="text-xl font-bold text-gray-900 mb-4">Track your parcel</h2>
        <div className="space-y-4">
          <div>
            <label className="label">Order ID (e.g. CB-1001)</label>
            <input className="input" value={orderId} onChange={(e) => setOrderId(e.target.value)} />
          </div>
          <button className="btn btn-primary w-full" onClick={track} disabled={loading}>
            {loading ? 'Looking up...' : 'Track'}
          </button>
          {error && <p className="text-sm text-red-600">{error}</p>}
        </div>
      </div>
      {order && (
        <div className="mt-6 card">
          <h3 className="font-semibold text-gray-900 mb-2">Order {order.orderNumber}</h3>
          <p className="text-sm text-gray-600">{order.receiverName} — {order.receiverAddress}</p>
          <p className="text-sm text-gray-600">{order.destinationCountry} • {order.weightKg} kg • {order.amount && formatMoney(order.amount)}</p>
          <div className="mt-4">
            <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${statusColor(order.status)}`}>
              {order.status.replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase())}
            </span>
          </div>
          {order.trackingNumber && (
            <div className="mt-3 text-sm text-gray-600">
              Tracking: <span className="font-mono">{order.trackingNumber}</span> ({order.trackingCarrier || 'India Post'})
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function statusColor(status: string): string {
  const map: Record<string, string> = {
    booked: 'bg-blue-50 text-blue-700 border-blue-100',
    picked_up: 'bg-blue-50 text-blue-700 border-blue-100',
    handed_to_office: 'bg-amber-50 text-amber-700 border-amber-100',
    shipped: 'bg-indigo-50 text-indigo-700 border-indigo-100',
    delivered: 'bg-green-50 text-green-700 border-green-100',
    cancelled: 'bg-red-50 text-red-700 border-red-100',
  }
  return map[status] || 'bg-gray-50 text-gray-700 border-gray-100'
}

