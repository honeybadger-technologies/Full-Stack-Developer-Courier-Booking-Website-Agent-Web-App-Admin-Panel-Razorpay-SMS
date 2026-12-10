'use client'

import { useEffect, useState } from 'react'
import { z } from 'zod'
import { type Rate } from '@/lib/store'

const rateSchema = z.object({
  destinationCountry: z.string().min(1),
  weightMinKg: z.coerce.number().nonnegative(),
  weightMaxKg: z.coerce.number().positive(),
  indiaPostRate: z.coerce.number().nonnegative(),
  margin: z.coerce.number().nonnegative(),
  currency: z.string().min(1),
})

export default function AdminRatesPage() {
  const [rates, setRates] = useState<Rate[]>([])
  const [loading, setLoading] = useState(true)
  const [form, setForm] = useState({
    destinationCountry: '', weightMinKg: '', weightMaxKg: '', indiaPostRate: '', margin: '', currency: 'INR',
  })
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)

  useEffect(() => {
    let mounted = true
    fetch('/api/rates')
      .then((r) => r.json())
      .then((data) => { if (!mounted) return; setRates(Array.isArray(data) ? data : []); setLoading(false) })
      .catch(() => setLoading(false))
    return () => { mounted = false }
  }, [])

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      rateSchema.parse(form)
      const res = await fetch('/api/rates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, weightMinKg: Number(form.weightMinKg), weightMaxKg: Number(form.weightMaxKg), indiaPostRate: Number(form.indiaPostRate), margin: Number(form.margin) }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed')
      setMessage({ kind: 'success', text: 'Rate saved' })
      setRates([...rates, data])
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'Failed to save rate' })
    }
  }

  if (loading) return <div className="max-w-4xl mx-auto px-4 py-8">Loading rates...</div>

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-bold text-gray-900">Rate tables & margin</h2>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="card p-4">
          <h3 className="font-semibold mb-4">Add / update rate</h3>
          <form onSubmit={save} className="space-y-3">
            <div>
              <label className="label" htmlFor="rate-country">Destination country</label>
              <input className="input" id="rate-country" required value={form.destinationCountry} onChange={(e) => setForm({ ...form, destinationCountry: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="rate-min">Min weight (kg)</label>
                <input className="input" id="rate-min" required type="number" value={form.weightMinKg} onChange={(e) => setForm({ ...form, weightMinKg: e.target.value })} />
              </div>
              <div>
                <label className="label" htmlFor="rate-max">Max weight (kg)</label>
                <input className="input" id="rate-max" required type="number" value={form.weightMaxKg} onChange={(e) => setForm({ ...form, weightMaxKg: e.target.value })} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="rate-india">India Post rate</label>
                <input className="input" id="rate-india" required type="number" value={form.indiaPostRate} onChange={(e) => setForm({ ...form, indiaPostRate: e.target.value })} />
              </div>
              <div>
                <label className="label" htmlFor="rate-margin">Margin</label>
                <input className="input" id="rate-margin" required type="number" value={form.margin} onChange={(e) => setForm({ ...form, margin: e.target.value })} />
              </div>
            </div>
            <div>
              <label className="label" htmlFor="rate-currency">Currency</label>
              <input className="input" id="rate-currency" required value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })} />
            </div>
            <button className="btn btn-primary w-full">Save rate</button>
          </form>
          {message && (
            <div className={`mt-3 p-2 rounded ${message.kind === 'success' ? 'bg-green-50 text-green-800 border border-green-100' : 'bg-red-50 text-red-800 border border-red-100'}`}>
              {message.text}
            </div>
          )}
        </div>
        <div className="card overflow-auto">
          <h3 className="font-semibold mb-4 p-4 border-b border-gray-200">Current rates</h3>
          <table>
            <thead>
              <tr><th className="text-left">Country</th><th className="text-left">Range (kg)</th><th className="text-right">India Post rate</th><th className="text-right">Margin</th></tr>
            </thead>
            <tbody>
              {rates.length === 0 ? (
                <tr><td colSpan={4} className="text-gray-600 p-4">No rates defined.</td></tr>
              ) : (
                rates.map((r) => (
                  <tr key={r.id}>
                    <td className="border-b border-gray-100 p-3">{r.destinationCountry}</td>
                    <td className="border-b border-gray-100 p-3">{r.weightMinKg} – {r.weightMaxKg}</td>
                    <td className="border-b border-gray-100 p-3 text-right">{r.indiaPostRate}</td>
                    <td className="border-b border-gray-100 p-3 text-right">{r.margin}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
