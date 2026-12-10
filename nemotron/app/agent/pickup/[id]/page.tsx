'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { formatMoney } from '@/lib/currency'
import { type Order } from '@/lib/store'
import {
  Html5Qrcode,
  type CameraDevice,
  type Html5QrcodeCameraScanConfig,
} from 'html5-qrcode'

const ORDER_RE = /CB-\d{4}/
const QR_READER_ID = 'agent-qr-reader'

// The scanner effect never re-subscribes on re-renders: the decode callback is
// read through a ref, so the effect deps are empty. This keeps the camera open
// across keystrokes instead of tearing it down and restarting it on every
// render (which used to throw from scanner.clear() / scanner.stop()).
function QrScanner({ onDecoded }: { onDecoded: (text: string) => void }) {
  const readerRef = useRef<HTMLDivElement>(null)
  const cbRef = useRef(onDecoded)
  cbRef.current = onDecoded
  const [error, setError] = useState('')

  useEffect(() => {
    let mounted = true
    let scanner: Html5Qrcode | null = null
    let started = false
    const start = async () => {
      try {
        scanner = new Html5Qrcode(QR_READER_ID)
        const cameras: CameraDevice[] = await Html5Qrcode.getCameras()
        const camera =
          cameras.find((c) => /back|rear|environment/i.test(c.label || '')) || cameras[0]
        if (!camera) throw new Error('No camera found')
        await scanner.start(
          camera.id,
          { fps: 10, qrbox: { width: 250, height: 250 } } as Html5QrcodeCameraScanConfig,
          (decodedText: string) => {
            if (mounted) cbRef.current(decodedText)
          },
          () => { /* per-frame scan errors are expected */ }
        )
        started = true
      } catch (err: unknown) {
        if (mounted) {
          setError(err instanceof Error ? err.message : 'Camera unavailable — use manual search instead')
        }
      }
    }
    if (readerRef.current) readerRef.current.id = QR_READER_ID
    start()
    return () => {
      mounted = false
      const s = scanner
      if (s && started) {
        try {
          s.clear()
        } catch {
          // clear() throws while scanning is ongoing; stop() below tears it down.
        }
        s.stop().catch(() => {})
      }
    }
  }, [])

  if (error) {
    return (
      <div className="card p-4">
        <p className="text-sm text-red-700 bg-red-50 p-3 rounded border border-red-100">{error}</p>
      </div>
    )
  }
  return (
    <div className="card w-full max-w-md aspect-square">
      <div ref={readerRef} id={QR_READER_ID} className="w-full h-full" />
    </div>
  )
}

export default function AgentPickupPage({ params }: { params: Promise<{ id: string }> }) {
  const router = useRouter()
  const [order, setOrder] = useState<Order | null>(null)
  const [pickupId, setPickupId] = useState('')
  const [loading, setLoading] = useState(true)

  const [actualWeight, setActualWeight] = useState('')
  const [photo, setPhoto] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)
  const [scanError, setScanError] = useState('')
  const [scanning, setScanning] = useState(false)

  useEffect(() => {
    let mounted = true
    params.then(async (p) => {
      if (!mounted) return
      try {
        setPickupId(p.id)
        const pickupsRes = await fetch('/api/pickups')
        const pickups = await pickupsRes.json()
        const pickup = Array.isArray(pickups) ? pickups.find((x: { id: string }) => x.id === p.id) : null
        if (!mounted) return
        if (!pickup) {
          setLoading(false)
          return
        }
        const orderRes = await fetch(`/api/orders/${encodeURIComponent(pickup.orderId)}`)
        const orderData = await orderRes.json()
        if (mounted) {
          setOrder(orderData)
          setActualWeight(String(orderData?.chargedWeightKg || ''))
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

  // Find a pickup for an order number / name / phone and open it.
  const openOrder = async (query: string) => {
    if (!query.trim()) return
    setMessage(null)
    setScanError('')
    try {
      const pickupsRes = await fetch('/api/pickups')
      // Read the body once: a Response body cannot be read twice.
      const body = await pickupsRes.json()
      if (!pickupsRes.ok) {
        setScanError((body as { error?: string })?.error || 'Lookup failed')
        return
      }
      const pickups = Array.isArray(body) ? body : []
      const match = pickups.find((p: { order?: { orderNumber?: string; receiverName?: string; receiverPhone?: string } }) =>
        p.order?.orderNumber?.toLowerCase() === query.toLowerCase().trim() ||
        p.order?.receiverName?.toLowerCase().includes(query.toLowerCase()) ||
        p.order?.receiverPhone?.includes(query.replace(/\s/g, ''))
      )
      if (match) {
        router.push(`/agent/pickup/${match.id}`)
        router.refresh()
        return
      }
      setScanError(`No pickup found for "${query}"`)
    } catch {
      setScanError('Lookup failed')
    }
  }

  const scan = useCallback((text: string) => {
    setScanError('')
    const found = text.match(ORDER_RE)
    if (!found) { setScanError('Scanned code is not an order number'); return }
    openOrder(found[0])
  }, [openOrder])

  const update = async (status: 'picked_up' | 'handed_to_office') => {
    if (!order || !pickupId) return
    setMessage(null)
    setScanError('')
    const aw = Number(actualWeight)
    const updates: { actualWeightKg?: number; photoUrl?: string; status: 'picked_up' | 'handed_to_office' } = { status }
    if (aw > 0) updates.actualWeightKg = aw
    if (photo) updates.photoUrl = photo

    try {
      const res = await fetch(`/api/pickups/${pickupId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Update failed')

      const { order: updated, repriced } = data
      if (updated) setOrder(updated)

      if (repriced) {
        const { previousAmount, newAmount, balance, smsTo } = repriced
        // Show the number the SMS was really sent to (the customer's phone,
        // falling back to the receiver phone), not the receiver's phone.
        const sentTo = smsTo ?? order.receiverPhone
        if (balance > 0) {
          setMessage({
            kind: 'success',
            text: `Marked as ${status.replace('_', ' ')}. Repriced ${actualWeight} kg ${order.destinationCountry}: ${formatMoney(newAmount)} (was ${formatMoney(previousAmount)}). Balance due ${formatMoney(balance)} — SMS payment link sent to ${sentTo}`,
          })
        } else if (balance < 0) {
          setMessage({
            kind: 'success',
            text: `Marked as ${status.replace('_', ' ')}. Repriced ${actualWeight} kg ${order.destinationCountry}: ${formatMoney(newAmount)} (was ${formatMoney(previousAmount)}). Credit of ${formatMoney(-balance)} — no payment needed`,
          })
        } else {
          setMessage({
            kind: 'success',
            text: `Marked as ${status.replace('_', ' ')}. Price confirmed at ${formatMoney(newAmount)}`,
          })
        }
      } else {
        setMessage({ kind: 'success', text: `Marked as ${status.replace('_', ' ')}` })
      }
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

      <div className="card space-y-4 mb-4">
        <h3 className="font-semibold">Scan sticker / identify parcel</h3>
        <div className="space-y-3">
          <div className="flex gap-2">
            <button
              className="btn btn-outline"
              onClick={() => setScanning((s) => !s)}
              disabled={scanning}
            >
              {scanning ? 'Scanning…' : 'Scan sticker'}
            </button>
            <button
              className="btn btn-outline"
              onClick={() => setScanning(false)}
              disabled={!scanning}
            >
              Close scanner
            </button>
          </div>
          {scanning && <QrScanner onDecoded={scan} />}
          <div>
            <label className="label" htmlFor="pickup-search">Or search by order ID / name / phone</label>
            <div className="flex gap-2">
              <input className="input flex-1" id="pickup-search" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
              <button className="btn btn-outline" onClick={() => openOrder(searchQuery)}>Search</button>
            </div>
          </div>
          {scanError && <p className="text-sm text-red-700">{scanError}</p>}
          <p className="text-xs text-gray-500">Scan the sticker QR to open the parcel. Manual search is the fallback.</p>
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
