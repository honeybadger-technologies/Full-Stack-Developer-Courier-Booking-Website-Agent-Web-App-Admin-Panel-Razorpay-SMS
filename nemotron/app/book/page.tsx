'use client'

import { useEffect, useState } from 'react'
import { useSession } from '@/components/useSession'
import { useRouter } from 'next/navigation'
import { formatMoney } from '@/lib/currency'

export default function BookPage() {
  const { user } = useSession()
  const router = useRouter()
  const [receiverName, setReceiverName] = useState('')
  const [receiverPhone, setReceiverPhone] = useState('')
  const [receiverAddress, setReceiverAddress] = useState('')
  const [country, setCountry] = useState('India')
  const [countries, setCountries] = useState<string[]>([])
  const [weight, setWeight] = useState('1')
  const [description, setDescription] = useState('Documents')
  const [submitting, setSubmitting] = useState(false)
  const [price, setPrice] = useState<{ indiaPostRate: number; margin: number; total: number; currency: string } | null>(null)
  const [priceError, setPriceError] = useState('')
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)

  useEffect(() => {
    let mounted = true
    fetch('/api/countries')
      .then((r) => r.json())
      .then((data) => {
        if (!mounted) return
        const loaded: string[] = Array.isArray(data?.countries) ? data.countries : []
        setCountries(loaded.length > 0 ? loaded : ['India'])
        if (loaded.length > 0 && !loaded.includes(country)) setCountry(loaded[0])
      })
      .catch(() => { if (mounted) setCountries(['India']) })
    return () => { mounted = false }
  }, [])

  const calculatePrice = async () => {
    const w = Number(weight)
    if (!w || w <= 0) return
    setPriceError('')
    try {
      const res = await fetch('/api/prices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ destinationCountry: country, weightKg: w }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'No shipping rate available')
      setPrice(data)
    } catch (err) {
      setPrice(null)
      setPriceError(err instanceof Error ? err.message : 'No shipping rate available')
    }
  }

  useEffect(() => {
    calculatePrice()
  }, [country, weight])

  const book = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setMessage(null)
    if (!price) {
      setMessage({ kind: 'error', text: priceError || 'Calculate a price before booking' })
      setSubmitting(false)
      return
    }
    const w = Number(weight)
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          receiverName,
          receiverPhone,
          receiverAddress,
          destinationCountry: country,
          weightKg: w,
          items: [{ description, weightKg: w, amount: price.total }],
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Booking failed')
      // Take the customer to pay for the order they just booked.
      router.push(`/pay/${data.orderNumber}`)
      router.refresh()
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
                {countries.map((c) => (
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

          <div className="card p-3 bg-gray-50 border border-gray-100">
            <p className="text-sm text-gray-600">Price before you book</p>
            {priceError ? (
              <p className="text-sm text-red-700">{priceError}</p>
            ) : price ? (
              <div className="space-y-1">
                <p className="text-sm text-gray-600 flex justify-between">
                  <span>India Post rate</span>
                  <span>{formatMoney(price.indiaPostRate, price.currency)}</span>
                </p>
                <p className="text-sm text-gray-600 flex justify-between">
                  <span>Fixed margin</span>
                  <span>{formatMoney(price.margin, price.currency)}</span>
                </p>
                <p className="text-base font-bold text-gray-900 flex justify-between">
                  <span>Total</span>
                  <span>{formatMoney(price.total, price.currency)}</span>
                </p>
              </div>
            ) : (
              <p className="text-sm text-gray-600">Calculating…</p>
            )}
          </div>

          <button
            className="btn btn-primary w-full"
            disabled={submitting || !price || !!priceError}
          >
            {submitting ? 'Booking...' : priceError ? 'No rate for this parcel' : 'Book parcel'}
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
