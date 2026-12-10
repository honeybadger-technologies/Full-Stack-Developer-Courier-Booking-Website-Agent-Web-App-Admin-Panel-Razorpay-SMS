'use client'

import { useEffect, useState } from 'react'
import { useSession } from '@/components/useSession'

type Tracking = {
  orderNumber: string
  status: string
  statusHistory: { status: string; at: string; by?: string }[]
  trackingNumber?: string
  trackingCarrier?: string
  trackingLink?: string
}

export default function TrackPage({ params }: { params: Promise<{ orderId: string }> }) {
  const { user } = useSession()
  const [orderId, setOrderId] = useState('')
  const [tracking, setTracking] = useState<Tracking | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const track = async (id: string) => {
    setLoading(true)
    setError('')
    setTracking(null)
    try {
      const res = await fetch(`/api/track/${encodeURIComponent(id)}`)
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Not found')
      setTracking(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Order not found')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let mounted = true
    params.then((p) => {
      if (!mounted) return
      track(p.orderId)
    })
    return () => { mounted = false }
  }, [params])

  return (
    <div className="max-w-md mx-auto px-4 py-8">
      <div className="card">
        <h2 className="text-xl font-bold text-gray-900 mb-4">Track your parcel</h2>
        <div className="space-y-4">
          <div>
            <label className="label" htmlFor="track-order-id">Order ID (e.g. CB-1001)</label>
            <input className="input" id="track-order-id" value={orderId} onChange={(e) => setOrderId(e.target.value)} />
          </div>
          <button className="btn btn-primary w-full" onClick={() => track(orderId)} disabled={loading}>
            {loading ? 'Looking up...' : 'Track'}
          </button>
          {error && <p className="text-sm text-red-600">{error}</p>}
        </div>
      </div>
      {tracking && (
        <div className="mt-6 card">
          <h3 className="font-semibold text-gray-900 mb-2">Order {tracking.orderNumber}</h3>
          <p className="text-sm text-gray-600">
            Status{' '}
            <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${statusColor(tracking.status)}`}>
              {tracking.status.replace(/_/g, ' ').replace(/\b\w/g, (match: string) => match.toUpperCase())}
            </span>
          </p>
          {tracking.statusHistory.length > 0 && (
            <div className="mb-4">
              <p className="text-xs font-semibold text-gray-500 uppercase mb-1">Status history</p>
              <div className="space-y-1">
                {tracking.statusHistory.map((entry, i) => (
                  <div key={i} className="text-sm text-gray-600 flex justify-between">
                    <span>{entry.status.replace(/_/g, ' ')}</span>
                    <span className="text-xs text-gray-400 font-mono">{new Date(entry.at).toLocaleString()}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          {tracking.trackingNumber && (
            <div className="mt-3 text-sm text-gray-600">
              Tracking: <span className="font-mono">{tracking.trackingNumber}</span> ({tracking.trackingCarrier || 'India Post'}){' '}
              {tracking.trackingLink && (
                <a href={tracking.trackingLink} target="_blank" rel="noopener" className="text-brand-600 underline ml-2">
                  View on India Post
                </a>
              )}
            </div>
          )}
          {user && (
            <a
              href={`/pickup-schedule?order=${encodeURIComponent(tracking.orderNumber)}`}
              className="mt-4 inline-block btn btn-outline text-sm"
            >
              Schedule a pickup for this order
            </a>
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
