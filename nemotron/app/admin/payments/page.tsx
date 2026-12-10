'use client'

import { useEffect, useState } from 'react'
import { type Payment, type Order } from '@/lib/store'
import { formatMoney } from '@/lib/currency'

export default function AdminPaymentsPage() {
  const [payments, setPayments] = useState<Payment[]>([])
  const [orders, setOrders] = useState<Order[]>([])
  const [orderId, setOrderId] = useState('')
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<'cash' | 'bank_transfer'>('cash')
  const [reference, setReference] = useState('')
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let mounted = true
    Promise.all([
      fetch('/api/payments/record').then((r) => {
        if (!r.ok) throw new Error(`Payments list failed (${r.status})`)
        return r.json()
      }),
      fetch('/api/orders').then((r) => {
        if (!r.ok) throw new Error(`Orders list failed (${r.status})`)
        return r.json()
      }),
    ])
      .then(([paymentsData, ordersData]) => {
        if (!mounted) return
        setPayments(Array.isArray(paymentsData) ? paymentsData : [])
        setOrders(Array.isArray(ordersData) ? ordersData : [])
        setError(null)
        setLoading(false)
      })
      .catch((err) => {
        if (!mounted) return
        setError(err instanceof Error ? err.message : 'Failed to load payments')
        setLoading(false)
      })
    return () => { mounted = false }
  }, [])

  const orderById = new Map(orders.map((o) => [o.id, o]))

  // Per-order reconciliation: amount due vs total paid.
  const reconciliation = orders.map((o) => {
    const due = (o.balanceDue ?? 0) > 0 ? o.balanceDue! : o.amount
    // Match payments stored by order id or by order number (legacy records).
    const paid = payments
      .filter((p) => p.orderId === o.id || p.orderId === o.orderNumber)
      .reduce((s, p) => s + p.amount, 0)
    const status = paid === 0 ? 'pending' : paid >= due ? 'reconciled' : 'underpaid'
    return { order: o, due, paid, status }
  })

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
      // Refresh payments so the new payment and reconciliation show.
      const refreshRes = await fetch('/api/payments/record')
      if (!refreshRes.ok) throw new Error(`Payments list failed (${refreshRes.status})`)
      const paymentsData = await refreshRes.json()
      setPayments(Array.isArray(paymentsData) ? paymentsData : [])
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'Failed to record' })
    }
  }

  if (loading) return <div className="max-w-4xl mx-auto px-4 py-8">Loading payments...</div>
  if (error) return (
    <div className="max-w-4xl mx-auto px-4 py-8 card border-red-200 bg-red-50">
      <h2 className="text-xl font-bold text-red-800">Payments</h2>
      <p className="text-red-700 mt-2">{error}</p>
      <p className="text-sm text-gray-600 mt-2">The payments list could not be loaded. Check the server console and try again.</p>
    </div>
  )

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-bold text-gray-900">Payments</h2>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1 card p-4">
          <h3 className="font-semibold mb-4">Record cash / bank transfer</h3>
          <form onSubmit={record} className="space-y-3">
            <div>
              <label className="label" htmlFor="pay-order-id">Order ID / number</label>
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

        <div className="lg:col-span-2 card overflow-auto">
          <h3 className="font-semibold mb-4 p-4 border-b border-gray-200">All payments</h3>
          <table className="w-full text-sm">
            <thead>
              <tr>
                <th className="text-left p-3 border-b">Order</th>
                <th className="text-left p-3 border-b">Method</th>
                <th className="text-right p-3 border-b">Amount</th>
                <th className="text-left p-3 border-b">Status</th>
                <th className="text-left p-3 border-b">Reference</th>
                <th className="text-left p-3 border-b">Recorded</th>
              </tr>
            </thead>
            <tbody>
              {payments.length === 0 ? (
                <tr><td colSpan={6} className="text-gray-600 p-4">No payments recorded.</td></tr>
              ) : (
                payments.map((p) => {
                  const order = orderById.get(p.orderId)
                  return (
                    <tr key={p.id} className="border-b border-gray-100">
                      <td className="p-3 font-mono text-xs">{order ? order.orderNumber : p.orderId}</td>
                      <td className="p-3 text-xs">{p.method}</td>
                      <td className="p-3 text-right text-xs">{formatMoney(p.amount)}</td>
                      <td className="p-3 text-xs">{p.status}</td>
                      <td className="p-3 text-xs font-mono">{p.reference || '-'}</td>
                      <td className="p-3 text-xs text-gray-500">{new Date(p.createdAt).toLocaleString()}</td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="mt-8 card overflow-auto">
        <h3 className="font-semibold mb-4 p-4 border-b border-gray-200">Order reconciliation (paid vs due)</h3>
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th className="text-left p-3 border-b">Order</th>
              <th className="text-right p-3 border-b">Amount due</th>
              <th className="text-right p-3 border-b">Paid</th>
              <th className="text-left p-3 border-b">Reconciled?</th>
            </tr>
          </thead>
          <tbody>
            {reconciliation.length === 0 ? (
              <tr><td colSpan={4} className="text-gray-600 p-4">No orders.</td></tr>
            ) : (
              reconciliation.map(({ order, due, paid, status }) => {
                const badge = status === 'reconciled'
                  ? 'bg-green-50 text-green-800 border border-green-100'
                  : status === 'underpaid'
                    ? 'bg-red-50 text-red-800 border border-red-100'
                    : 'bg-gray-100 text-gray-600 border border-gray-200'
                return (
                  <tr key={order.id} className="border-b border-gray-100">
                    <td className="p-3 font-mono text-xs">{order.orderNumber}</td>
                    <td className="p-3 text-right text-xs">{formatMoney(due)}</td>
                    <td className="p-3 text-right text-xs">{formatMoney(paid)}</td>
                    <td className={`p-3 text-xs font-semibold ${badge}`}>{status}</td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
        <p className="text-xs text-gray-500 p-4 border-t border-gray-100">
          Amount due is the outstanding balance when one exists, otherwise the full order amount.{' '}
          <span className="font-semibold text-green-700">reconciled</span> = paid covers the due,{' '}
          <span className="font-semibold text-red-700">underpaid</span> = partial,{' '}
          <span className="font-semibold text-gray-700">pending</span> = no payment yet.
        </p>
      </div>
    </div>
  )
}
