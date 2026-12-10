'use client'

import { useState } from 'react'
import { useSession } from '@/components/useSession'

export default function PickupSchedulePage() {
  const { user } = useSession()
  const [orderId, setOrderId] = useState('')
  const [date, setDate] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)

  if (!user) {
    return (
      <div className="max-w-md mx-auto px-4 py-8 card">
        <h2 className="text-xl font-bold mb-4">Sign in to schedule a pickup</h2>
        <a href="/login" className="btn btn-primary">Sign in</a>
      </div>
    )
  }

  const schedule = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setMessage(null)
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}`)
      const order = await res.json()
      if (!res.ok) throw new Error(order.error || 'Order not found')
      if (order.customerId !== user.id) throw new Error('Not your order')
      await fetch('/api/orders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pickupScheduledAt: date, status: 'booked' }),
      })
      setMessage({ kind: 'success', text: `Pickup scheduled for ${order.orderNumber} on ${date}` })
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'Failed to schedule' })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="max-w-md mx-auto px-4 py-8">
      <form onSubmit={schedule} className="card space-y-4">
        <h2 className="text-xl font-bold text-gray-900">Schedule a pickup</h2>
        <div className="space-y-4">
          <div>
            <label className="label" htmlFor="pickup-order-id">Order ID</label>
            <input className="input" id="pickup-order-id" required value={orderId} onChange={(e) => setOrderId(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="pickup-date">Pickup date</label>
            <input className="input" id="pickup-date" type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <button className="btn btn-primary w-full" disabled={submitting}>
            {submitting ? 'Scheduling...' : 'Schedule pickup'}
          </button>
        </div>
        {message && (
          <div className={`p-3 rounded ${message.kind === 'success' ? 'bg-green-50 text-green-800 border border-green-100' : 'bg-red-50 text-red-800 border border-red-100'}`}>
            {message.text}
          </div>
        )}
      </form>
    </div>
  )
}
