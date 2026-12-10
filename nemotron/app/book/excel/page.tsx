'use client'

import { useState } from 'react'
import { useSession } from '@/components/useSession'
import { formatMoney } from '@/lib/currency'

export default function ExcelBookPage() {
  const { user } = useSession()
  const [csv, setCsv] = useState('')
  const [items, setItems] = useState<{ description: string; weightKg: number; amount: number }[]>([])
  const [preview, setPreview] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)

  if (!user) {
    return (
      <div className="max-w-md mx-auto px-4 py-8 card">
        <h2 className="text-xl font-bold mb-4">Sign in to book multiple parcels</h2>
        <a href="/login" className="btn btn-primary">Sign in</a>
      </div>
    )
  }

  const parse = async () => {
    const res = await fetch('/api/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'text/csv' },
      body: csv,
    })
    const data = await res.json()
    if (!res.ok) { setMessage({ kind: 'error', text: data.error || 'Parse failed' }); return }
    setItems(data.items)
    setPreview(true)
  }

  const bookAll = async () => {
    setSubmitting(true)
    setMessage(null)
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          receiverName: 'Bulk receiver',
          receiverPhone: '',
          receiverAddress: '',
          destinationCountry: 'India',
          weightKg: items.reduce((s, i) => s + i.weightKg, 0),
          items,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Booking failed')
      setMessage({ kind: 'success', text: `Booked ${data.orderNumber}` })
      setItems([]); setPreview(false); setCsv('')
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'Booking failed' })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="max-w-lg mx-auto px-4 py-8">
      <div className="card mb-6">
        <h2 className="text-xl font-bold text-gray-900 mb-2">Book many parcels (CSV upload)</h2>
        <p className="text-sm text-gray-600 mb-4">CSV columns: <code className="font-mono text-xs">description,weightKg,amount</code>. One parcel per row.</p>
        <textarea
          className="input mb-3"
          rows={6}
          placeholder="description,weightKg,amount\nDocuments,0.5,290\nGadget,1.2,650"
          value={csv}
          onChange={(e) => setCsv(e.target.value)}
        />
        <button className="btn btn-outline" onClick={parse}>Preview parcels</button>
      </div>
      {preview && items.length > 0 && (
        <div className="card mb-6">
          <h3 className="font-semibold mb-3">Preview ({items.length} parcels)</h3>
          <table>
            <thead>
              <tr><th>Description</th><th>Weight</th><th>Amount</th></tr>
            </thead>
            <tbody>
              {items.map((it, i) => (
                <tr key={i}>
                  <td>{it.description}</td><td>{it.weightKg} kg</td><td>{formatMoney(it.amount)}</td>
                </tr>
              ))}
              <tr>
                <td className="font-semibold">Total</td>
                <td className="font-semibold">{items.reduce((s, i) => s + i.weightKg, 0)} kg</td>
                <td className="font-semibold">{formatMoney(items.reduce((s, i) => s + i.amount, 0))}</td>
              </tr>
            </tbody>
          </table>
          <button className="btn btn-primary mt-3" onClick={bookAll} disabled={submitting}>
            {submitting ? 'Booking...' : 'Book all parcels'}
          </button>
          {message && (
            <div className={`mt-3 p-2 rounded ${message.kind === 'success' ? 'bg-green-50 text-green-800 border border-green-100' : 'bg-red-50 text-red-800 border border-red-100'}`}>
              {message.text}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
