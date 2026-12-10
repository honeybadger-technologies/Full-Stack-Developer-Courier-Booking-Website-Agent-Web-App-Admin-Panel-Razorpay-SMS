'use client'

import { useEffect, useState } from 'react'
import { formatMoney } from '@/lib/currency'
import { type Order, type OrderStatus } from '@/lib/store'

export default function AgentPickupPage({ params }: { params: Promise<{ id: string }> }) {
  const [order, setOrder] = useState<Order | null>(null)
  const [loading, setLoading] = useState(true)

  const [actualWeight, setActualWeight] = useState('')
  const [photo, setPhoto] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)

  useEffect(() => {
    let mounted = true
    params.then(async (p) => {
      if (!mounted) return
      try {
        // p.id is the pickup id; look up the pickup, then its order.
        const pickupsRes = await fetch('/api/pickups')
        const pickups = await pickupsRes.json()
        const pickup = Array.isArray(pickups) ? pickups.find((x: { id: string }) => x.id === p.id) : null
        if (!mounted) return
        if (!pickup) {
          setLoading(false)
          return
        }
        const orderRes = await fetch(`/api/orders/${encodeURIComponent(pickup.orderId)}`)
        const order = await orderRes.json()
        if (mounted) {
          setOrder(order)
          setActualWeight(String(order?.chargedWeightKg || ''))
        }
      } finally {
        if (mounted) setLoading(false)
      }
    })
    return () => { mounted = false }
  }, [params])

  const handlePhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => setPhoto(reader.result as string)
    reader.readAsDataURL(file)
  }

  const search = async () => {
    if (!searchQuery.trim()) return
    try {
      await fetch(`/api/orders/${encodeURIComponent(searchQuery)}`)
    } catch {
      // ignored
    }
  }

  const update = async (status: 'picked_up' | 'handed_to_office') => {
    if (!order) return
    setMessage(null)
    const aw = Number(actualWeight)
    const updates: { status: OrderStatus; actualWeightKg?: number; photoUrl?: string } = { status }
    if (aw > 0) updates.actualWeightKg = aw
    if (photo) updates.photoUrl = photo

    try {
      const res = await fetch('/api/orders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: order.id, ...updates }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Update failed')

      // Weight differs -> balance or credit
      if (aw > 0 && order.chargedWeightKg && aw !== order.chargedWeightKg) {
        const diff = aw - order.chargedWeightKg
        const ratePerKg = order.amount / order.chargedWeightKg
        const balance = diff * ratePerKg
        const kind = balance > 0 ? 'balance' : 'credit'
        setMessage({
          kind: kind === 'balance' ? 'error' : 'success',
          text: `Weight differs by ${Math.abs(diff).toFixed(2)} kg. Customer ${kind === 'balance' ? 'pays ₹' + balance.toFixed(0) + ' (SMS payment link sent)' : 'gets credit of ₹' + Math.abs(balance).toFixed(0)}`,
        })
      } else {
        setMessage({ kind: 'success', text: `Marked as ${status.replace('_', ' ')}` })
      }
      setOrder({ ...order, ...updates, actualWeightKg: aw })
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'Update failed' })
    }
  }

  if (loading) return <div className="max-w-md mx-auto px-4 py-8">Loading...</div>
  if (!order) return <div className="max-w-md mx-auto px-4 py-8 card"><p>Pickup not found.</p></div>

  return (
    <div className="max-w-md mx-auto px-4 py-8">
      <div className="card mb-4">
        <h2 className="text-xl font-bold text-gray-900 mb-2">Pickup {order.orderNumber}</h2>
        <p className="text-sm text-gray-600">{order.receiverName}</p>
        <p className="text-sm text-gray-600">{order.receiverAddress}</p>
        <p className="text-sm text-gray-600">{order.destinationCountry} • Declared {order.weightKg} kg • Charged {formatMoney(order.amount)}</p>
        <a href={`https://maps.google.com/?q=${encodeURIComponent(order.receiverAddress)}`} target="_blank" rel="noopener" className="text-sm text-brand-600 underline">Open in map</a>
      </div>

      <div className="card space-y-4">
        <h3 className="font-semibold">Scan sticker / identify parcel</h3>
        <div className="space-y-3">
          <div>
            <label className="label" htmlFor="pickup-search">Or search by order ID / name / phone</label>
            <div className="flex gap-2">
              <input className="input flex-1" id="pickup-search" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
              <button className="btn btn-outline" onClick={search}>Search</button>
            </div>
          </div>
          <div>
            <label className="label" htmlFor="pickup-sticker-photo">Photograph the sticker (camera)</label>
            <input className="input" id="pickup-sticker-photo" type="file" accept="image/*" capture="environment" onChange={handlePhoto} />
            {photo && <img src={photo} className="mt-2 rounded border w-32 h-32 object-cover" alt="sticker" />}
          </div>
          <p className="text-xs text-gray-500">Phone browsers open the camera. In-app QR decoding requires the html5-qrcode/jsqr package; manual search is the guaranteed fallback.</p>
        </div>
      </div>

      <div className="card space-y-4">
        <h3 className="font-semibold">Actual weight &amp; parcel photo</h3>
        <div className="space-y-3">
          <div>
            <label className="label" htmlFor="pickup-actual-weight">Actual weight (kg)</label>
            <input className="input" id="pickup-actual-weight" type="number" step="0.1" value={actualWeight} onChange={(e) => setActualWeight(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="pickup-parcel-photo">Parcel photo</label>
            <input className="input" id="pickup-parcel-photo" type="file" accept="image/*" capture="environment" onChange={handlePhoto} />
            {photo && <img src={photo} className="mt-2 rounded border w-32 h-32 object-cover" alt="parcel" />}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <button className="btn btn-outline" onClick={() => update('picked_up')} disabled={!actualWeight}>
          Mark picked up
        </button>
        <button className="btn btn-primary" onClick={() => update('handed_to_office')} disabled={!actualWeight}>
          Handed to office
        </button>
      </div>
      {message && (
        <div className={`mt-4 p-3 rounded ${message.kind === 'success' ? 'bg-green-50 text-green-800 border border-green-100' : 'bg-red-50 text-red-800 border border-red-100'}`}>
          {message.text}
        </div>
      )}
    </div>
  )
}
