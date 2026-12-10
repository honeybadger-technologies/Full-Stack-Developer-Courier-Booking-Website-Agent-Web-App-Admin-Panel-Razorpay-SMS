'use client'

import { useState } from 'react'
import { useSession } from '@/components/useSession'

export default function BookPage() {
  const { user } = useSession()
  const [receiverName, setReceiverName] = useState('')
  const [receiverPhone, setReceiverPhone] = useState('')
  const [receiverAddress, setReceiverAddress] = useState('')
  const [country, setCountry] = useState('India')
  const [weight, setWeight] = useState('1')
  const [description, setDescription] = useState('Documents')
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)

  const book = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setMessage(null)
    const amount = Number(weight) * 100 // placeholder; price comes from calculator in real flow
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          receiverName,
          receiverPhone,
          receiverAddress,
          destinationCountry: country,
          weightKg: Number(weight),
          items: [{ description, weightKg: Number(weight), amount }],
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Booking failed')
      setMessage({ kind: 'success', text: `Booked ${data.orderNumber}` })
      setReceiverName(''); setReceiverPhone(''); setReceiverAddress(''); setDescription(''); setWeight('1')
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'Booking failed' })
    } finally {
      setSubmitting(false)
    }
  }

  if (!user) {
    return (
      <div className="max-w-md mx-auto px-4 py-8 card">
        <h2 className="text-xl font-bold mb-4">Sign in to book</h2>
        <p className="text-gray-600 mb-4">Please sign in as a customer to place a booking.</p>
        <a href="/login" className="btn btn-primary">Sign in</a>
      </div>
    )
  }

  return (
    <div className="max-w-md mx-auto px-4 py-8">
      <form onSubmit={book} className="card space-y-4">
        <h2 className="text-xl font-bold text-gray-900">Book a parcel</h2>
        <div className="space-y-4">
          <div>
            <label className="label" htmlFor="book-receiver-name">Receiver name</label>
            <input className="input" id="book-receiver-name" required value={receiverName} onChange={(e) => setReceiverName(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="book-receiver-phone">Receiver phone</label>
            <input className="input" id="book-receiver-phone" required type="tel" value={receiverPhone} onChange={(e) => setReceiverPhone(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="book-receiver-address">Receiver address</label>
            <textarea className="input" id="book-receiver-address" required minLength={5} value={receiverAddress} onChange={(e) => setReceiverAddress(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label" htmlFor="book-country">Destination country</label>
              <select className="input" id="book-country" value={country} onChange={(e) => setCountry(e.target.value)}>
                {['India', 'USA', 'UK', 'Australia', 'Germany', 'Canada'].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="book-weight">Weight (kg)</label>
              <input className="input" id="book-weight" type="number" step="0.1" required value={weight} onChange={(e) => setWeight(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="book-description">Description</label>
            <input className="input" id="book-description" value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <button className="btn btn-primary w-full" disabled={submitting}>
            {submitting ? 'Booking...' : 'Book parcel'}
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
