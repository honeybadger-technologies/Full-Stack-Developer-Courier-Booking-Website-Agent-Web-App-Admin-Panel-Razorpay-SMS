'use client'

import { useEffect, useState } from 'react'
import { type Payment } from '@/lib/store'

export default function AdminPaymentsPage() {
  const [payments, setPayments] = useState<Payment[]>([])
  const [orderId, setOrderId] = useState('')
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<'cash' | 'bank_transfer'>('cash')
  const [reference, setReference] = useState('')
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)

  useEffect(() => {
    let mounted = true
    fetch('/api/payments')
      .then((r) => r.json())
      .then((data) => { if (!mounted) return; setPayments(Array.isArray(data) ? data : []); setLoading(false) })
      .catch(() => setLoading(false))
    return () => { mounted = false }
  }, [])

  const record = async (e: React.FormEvent) => {
    e.preventDefault()
    setMessage(null)
    try {
      const res = await fetch('/api/payments/record', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId, amount: Number(amount), method, reference }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed')
      setMessage({ kind: 'success', text: 'Payment recorded' })
      setOrderId(''); setAmount(''); setReference('')
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'Failed to record' })
    }
  }

  if (loading) return <div className="max-w-4xl mx-auto px-4 py-8">Loading payments...</div>

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-bold text-gray-900">Payments</h2>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="card p-4">
          <h3 className="font-semibold mb-4">Record cash / bank transfer</h3>
          <form onSubmit={record} className="space-y-3">
            <div>
              <label className="label" htmlFor="pay-order-id">Order ID</label>
              <input className="input" id="pay-order-id" required value={orderId} onChange={(e) => setOrderId(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="pay-amount">Amount</label>
                <input className="input" id="pay-amount" required type="number" value={amount} onChange={(e) => setAmount(e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="pay-method">Method</label>
                <select className="input" id="pay-method" value={method} onChange={(e) => setMethod(e.target.value as 'cash' | 'bank_transfer')}>
                  <option value="cash">Cash</option>
                  <option value="bank_transfer">Bank transfer</option>
                </select>
              </div>
            </div>
            <div>
              <label className="label" htmlFor="pay-reference">Reference / transaction ID</label>
              <input className="input" id="pay-reference" required value={reference} onChange={(e) => setReference(e.target.value)} />
            </div>
            <button className="btn btn-primary w-full">Record payment</button>
          </form>
          {message && (
            <div className={`mt-3 p-2 rounded ${message.kind === 'success' ? 'bg-green-50 text-green-800 border border-green-100' : 'bg-red-50 text-red-800 border border-red-100'}`}>
              {message.text}
            </div>
          )}
        </div>
        <div className="card overflow-auto">
          <h3 className="font-semibold mb-4 p-4 border-b border-gray-200">All payments</h3>
          <table>
            <thead>
              <tr><th className="text-left">Order</th><th className="text-left">Method</th><th className="text-right">Amount</th><th className="text-left">Status</th><th className="text-left">Reference</th></tr>
            </thead>
            <tbody>
              {payments.length === 0 ? (
                <tr><td colSpan={5} className="text-gray-600 p-4">No payments recorded.</td></tr>
              ) : (
                payments.map((p) => (
                  <tr key={p.id}>
                    <td className="border-b border-gray-100 p-3 font-mono text-xs">{p.orderId}</td>
                    <td className="border-b border-gray-100 p-3 text-xs">{p.method}</td>
                    <td className="border-b border-gray-100 p-3 text-right text-xs">{p.amount}</td>
                    <td className="border-b border-gray-100 p-3 text-xs">{p.status}</td>
                    <td className="border-b border-gray-100 p-3 text-xs font-mono">{p.reference || '-'}</td>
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
