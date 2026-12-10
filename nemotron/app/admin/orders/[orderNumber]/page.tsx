'use client'

import { useEffect, useState } from 'react'
import { formatMoney } from '@/lib/currency'
import { type Order } from '@/lib/store'

export default function AdminOrderDetailPage({ params }: { params: Promise<{ orderNumber: string }> }) {
  const [order, setOrder] = useState<Order | null>(null)
  const [loading, setLoading] = useState(true)
  const [trackingNumber, setTrackingNumber] = useState('')
  const [trackingCarrier, setTrackingCarrier] = useState('India Post')
  const [status, setStatus] = useState('')
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)

  useEffect(() => {
    let mounted = true
    params.then((p) => {
      fetch(`/api/orders/${encodeURIComponent(p.orderNumber)}`)
        .then((r) => r.json())
        .then((data) => {
          if (!mounted) return
          setOrder(data)
          setStatus(data.status)
          setTrackingNumber(data.trackingNumber || '')
          setTrackingCarrier(data.trackingCarrier || 'India Post')
          setLoading(false)
        })
    })
    return () => { mounted = false }
  }, [params])

  const save = async (field: string, value: string) => {
    if (!order) return
    const res = await fetch('/api/orders', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: order.id, [field]: value }),
    })
    const data = await res.json()
    if (res.ok) {
      setOrder({ ...order, [field]: value })
      setMessage({ kind: 'success', text: 'Updated' })
    } else {
      setMessage({ kind: 'error', text: data.error || 'Update failed' })
    }
  }

  if (loading) return <div className="max-w-4xl mx-auto px-4 py-8">Loading...</div>
  if (!order) return <div className="max-w-md mx-auto px-4 py-8 card">Order not found.</div>

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <div className="card mb-6">
        <h2 className="text-xl font-bold text-gray-900 mb-2">Order {order.orderNumber}</h2>
        <p className="text-sm text-gray-600">{order.receiverName} — {order.receiverAddress}</p>
        <p className="text-sm text-gray-600">{order.destinationCountry} • {order.weightKg} kg • {formatMoney(order.amount)}</p>
        <p className="text-sm text-gray-600">Payment: {order.paymentStatus} • {order.paymentMethod || '-'}</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="card p-4">
          <label className="label" htmlFor="order-status">Status</label>
          <select id="order-status" value={status} onChange={(e) => setStatus(e.target.value)} className="input w-full">
            {['booked', 'picked_up', 'handed_to_office', 'shipped', 'delivered', 'cancelled'].map((s) => (
              <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
            ))}
          </select>
          <button className="btn btn-primary mt-3 w-full" onClick={() => save('status', status)}>Save status</button>
        </div>
        <div className="card p-4">
          <label className="label" htmlFor="order-tracking">Tracking number</label>
          <input className="input w-full" id="order-tracking" value={trackingNumber} onChange={(e) => setTrackingNumber(e.target.value)} />
          <label className="label mt-2 block" htmlFor="order-carrier">Carrier</label>
          <input className="input w-full" id="order-carrier" value={trackingCarrier} onChange={(e) => setTrackingCarrier(e.target.value)} />
          <button className="btn btn-primary mt-3 w-full" onClick={() => {
            save('trackingNumber', trackingNumber)
            save('trackingCarrier', trackingCarrier)
          }}>Save tracking</button>
          {order.trackingNumber && (
            <p className="mt-2 text-sm text-gray-600">Tracking link: <a href={`https://track.indiapost.gov.in/${order.trackingNumber}`} target="_blank" rel="noopener" className="text-brand-600 underline">View on India Post</a></p>
          )}
        </div>
        <div className="card p-4">
          <h3 className="font-semibold text-sm">Print</h3>
          <div className="space-y-2">
            <a href={`/admin/print/sticker/${order.orderNumber}`} className="btn btn-outline w-full">Print A6 sticker</a>
            <a href={`/api/print/customs/${order.orderNumber}`} className="btn btn-outline w-full">Download CN22/CN23 customs PDF</a>
            <a href={`/api/print/invoice/${order.orderNumber}`} className="btn btn-outline w-full">Download GST invoice PDF</a>
          </div>
        </div>
      </div>
      {message && (
        <div className={`mt-4 p-3 rounded ${message.kind === 'success' ? 'bg-green-50 text-green-800 border border-green-100' : 'bg-red-50 text-red-800 border border-red-100'}`}>
          {message.text}
        </div>
      )}
    </div>
  )
}
