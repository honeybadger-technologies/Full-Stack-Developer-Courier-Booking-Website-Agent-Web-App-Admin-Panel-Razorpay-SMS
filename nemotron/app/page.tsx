'use client'

import { useEffect, useState } from 'react'
import { formatMoney } from '@/lib/currency'

export default function HomePage() {
  const [country, setCountry] = useState('India')
  const [countries, setCountries] = useState<string[]>([])
  const [weight, setWeight] = useState('0.5')
  const [result, setResult] = useState<{ indiaPostRate: number; margin: number; total: number; currency: string } | null>(null)
  const [fetching, setFetching] = useState(false)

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

  const calculate = async () => {
    setFetching(true)
    try {
      const res = await fetch('/api/prices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ destinationCountry: country, weightKg: Number(weight) }),
      })
      const data = await res.json()
      if (!res.ok) { setResult(null); return }
      setResult(data)
    } catch {
      setResult(null)
    } finally {
      setFetching(false)
    }
  }

  useEffect(() => {
    calculate()
  }, [country, weight])

  return (
    <div className="max-w-2xl mx-auto px-4 py-8">
      <div className="card">
        <h1 className="text-2xl font-bold text-gray-900 mb-2">Price calculator</h1>
        <p className="text-gray-600 mb-6">India Post rate + fixed margin (set in admin). All prices in INR.</p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="label" htmlFor="home-country">Destination country</label>
            <select
              className="input"
              id="home-country"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
            >
              {countries.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="home-weight">Weight (kg)</label>
            <input className="input" id="home-weight" type="number" step="0.1" value={weight} onChange={(e) => setWeight(e.target.value)} />
          </div>
          <div className="flex items-end">
            <button className="btn btn-primary" onClick={calculate} disabled={fetching}>
              {fetching ? 'Calculating...' : 'Calculate price'}
            </button>
          </div>
        </div>
        {result && (
          <div className="mt-6 p-4 bg-brand-50 border border-brand-100 rounded-lg">
            <div className="flex items-center justify-between">
              <span className="text-gray-600">Estimated price</span>
              <span className="text-xl font-bold text-brand-600">{formatMoney(result.total, result.currency)}</span>
            </div>
            <div className="mt-2 text-sm text-gray-600 space-y-1">
              <div className="flex justify-between">
                <span>India Post rate</span>
                <span>{formatMoney(result.indiaPostRate, result.currency)}</span>
              </div>
              <div className="flex justify-between">
                <span>Fixed margin</span>
                <span>{formatMoney(result.margin, result.currency)}</span>
              </div>
            </div>
          </div>
        )}
      </div>
      <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="card">
          <h3 className="font-semibold mb-2">1. Price</h3>
          <p className="text-sm text-gray-600">Calculate by destination and weight.</p>
        </div>
        <div className="card">
          <h3 className="font-semibold mb-2">2. Book</h3>
          <p className="text-sm text-gray-600">Book a single parcel or upload many via Excel.</p>
        </div>
        <div className="card">
          <h3 className="font-semibold mb-2">3. Pay & track</h3>
          <p className="text-sm text-gray-600">Pay online (UPI, cards, net banking) and track your parcel.</p>
        </div>
      </div>
    </div>
  )
}
