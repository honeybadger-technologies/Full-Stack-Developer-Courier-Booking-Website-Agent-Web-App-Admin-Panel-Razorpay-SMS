'use client'

import { useState } from 'react'
import { useSession } from '@/components/useSession'
import { formatMoney } from '@/lib/currency'

type Row = {
  receiverName: string
  receiverPhone: string
  receiverAddress: string
  destinationCountry: string
  weightKg: number
  description: string
  amount?: number
  error?: string
  booked?: boolean
  orderNumber?: string
}

export default function ExcelBookPage() {
  const { user } = useSession()
  const [file, setFile] = useState<File | null>(null)
  const [rows, setRows] = useState<Row[]>([])
  const [preview, setPreview] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)
  const [lastBooked, setLastBooked] = useState<string[]>([])

  if (!user) {
    return (
      <div className="max-w-md mx-auto px-4 py-8 card">
        <h2 className="text-xl font-bold mb-4">Sign in to book multiple parcels</h2>
        <p className="text-gray-600 mb-4">Please sign in as a customer to place a booking.</p>
        <a href="/login" className="btn btn-primary">Sign in</a>
      </div>
    )
  }

  const parse = async () => {
    if (!file) return
    setMessage(null)
    const form = new FormData()
    form.append('file', file)
    try {
      const res = await fetch('/api/upload', { method: 'POST', body: form })
      const data = await res.json()
      if (!res.ok) { setMessage({ kind: 'error', text: data.error || 'Parse failed' }); return }
      setRows((data.rows || []).map((r: Row) => ({ ...r, booked: false })))
      setPreview(true)
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'Parse failed' })
    }
  }

  const bookAll = async () => {
    setSubmitting(true)
    setMessage(null)
    const valid = rows.filter((r) => r.amount !== undefined && !r.error && !r.booked)
    if (valid.length === 0) {
      setSubmitting(false)
      setMessage({ kind: 'error', text: 'No valid parcels to book' })
      return
    }
    try {
      const created: string[] = []
      for (const row of valid) {
        const res = await fetch('/api/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            receiverName: row.receiverName,
            receiverPhone: row.receiverPhone,
            receiverAddress: row.receiverAddress,
            destinationCountry: row.destinationCountry,
            weightKg: row.weightKg,
            items: [{ description: row.description, weightKg: row.weightKg, amount: row.amount! }],
          }),
        })
        if (!res.ok) throw new Error('Booking failed')
        const data = await res.json()
        created.push(data.orderNumber)
      }
      setRows((current) => current.map((r) => (r.amount !== undefined && !r.error && !r.booked ? { ...r, booked: true, orderNumber: created.shift() } : r)))
      const total = rows.filter((r) => r.amount !== undefined && !r.error).reduce((s, r) => s + (r.amount || 0), 0)
      setLastBooked([...created])
      setMessage({
        kind: 'success',
        text: `Booked ${created.length} parcel${created.length === 1 ? '' : 's'} (${created.join(', ')}). Total ₹${total.toFixed(0)}.`,
      })
      setPreview(false)
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'Booking failed' })
    } finally {
      setSubmitting(false)
    }
  }

  const validCount = rows.filter((r) => r.amount !== undefined && !r.error).length
  const errorCount = rows.filter((r) => !!r.error).length
  const total = rows.filter((r) => r.amount !== undefined && !r.error).reduce((s, r) => s + (r.amount || 0), 0)

  if (!user) return null

  return (
    <div className="max-w-lg mx-auto px-4 py-8">
      <div className="card mb-6">
        <h2 className="text-xl font-bold text-gray-900 mb-2">Book many parcels (Excel / CSV upload)</h2>
        <p className="text-sm text-gray-600 mb-4">
          Upload <code className="font-mono text-xs">.xlsx</code> or <code className="font-mono text-xs">.csv</code> with columns:{' '}
          <code className="font-mono text-xs">receiver name, receiver phone, receiver address, country, weight, description</code>.{' '}
          Each row is priced server-side from the rate table.
        </p>
        <input
          type="file"
          accept=".xlsx,.xls,.csv"
          className="input mb-3 block w-full text-sm"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
        <button className="btn btn-outline" onClick={parse} disabled={!file || submitting}>
          {submitting ? 'Parsing...' : 'Preview parcels'}
        </button>
        {message && (
          <div className={`mt-3 p-2 rounded ${message.kind === 'success' ? 'bg-green-50 text-green-800 border border-green-100' : 'bg-red-50 text-red-800 border border-red-100'}`}>
            {message.text}
          </div>
        )}
        {message?.kind === 'success' && lastBooked.length > 0 && (
          <a
            href={`/pay?orders=${lastBooked.join(',')}`}
            className="btn btn-primary mt-3 block w-fit"
          >
            Pay all booked orders now
          </a>
        )}
      </div>

      {preview && rows.length > 0 && (
        <div className="card mb-6">
          <h3 className="font-semibold mb-3">Preview ({rows.length} rows)</h3>
          <table className="text-sm">
            <thead>
              <tr>
                <th className="text-left">Receiver</th>
                <th className="text-left">Phone</th>
                <th className="text-left">Country</th>
                <th className="text-left">Weight</th>
                <th className="text-left">Price</th>
                <th className="text-left">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={i} className={row.error ? 'text-red-700' : ''}>
                  <td>{row.receiverName}</td>
                  <td>{row.receiverPhone}</td>
                  <td>{row.destinationCountry}</td>
                  <td>{row.weightKg} kg</td>
                  <td>{row.error ? '-' : formatMoney(row.amount || 0)}</td>
                  <td>
                    {row.error ? row.error : row.booked ? `Booked — ${row.orderNumber}` : 'Ready to book'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-4 flex justify-between items-center">
            <div className="text-sm font-medium">
              {validCount} valid &nbsp;•&nbsp; {errorCount} with errors &nbsp;•&nbsp; Total {formatMoney(total)}
            </div>
            <button
              className="btn btn-primary"
              onClick={bookAll}
              disabled={submitting || validCount === 0}
            >
              {submitting ? 'Booking...' : `Book ${validCount} valid parcel${validCount === 1 ? '' : 's'}`}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
