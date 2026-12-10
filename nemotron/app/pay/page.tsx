'use client'

import { useEffect, useState } from 'react'
import { useSession } from '@/components/useSession'
import { useRouter } from 'next/navigation'
import { formatMoney } from '@/lib/currency'
import { type Order } from '@/lib/store'

// Batch payment page: one mock Razorpay payment pays every order listed in
// ?orders= that belongs to the signed-in customer, marking each one paid.
// Reached from /account ("Pay all unpaid") and from the Excel booking success
// button. Single-order payments still use /pay/[orderId].
export default function BatchPayPage() {
  const { user } = useSession()
  const router = useRouter()
  const [mode] = useState<'test' | 'live'>('test')
  const [paying, setPaying] = useState(false)
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)
  const [orders, setOrders] = useState<Order[]>([])

  useEffect(() => {
    let mounted = true
    const load = async () => {
      const raw = typeof window !== 'undefined' ? window.location.search : ''
      const ids: string[] = raw
        ? (new URLSearchParams(raw)
            .get('orders')
            ?.split(',')
            .map((s) => s.trim())
            .filter(Boolean) || [])
        : []
      if (!user || !ids.length) {
        if (mounted) setOrders([])
        return
      }
      const fetched: Order[] = []
      for (const id of ids) {
        try {
          const res = await fetch(`/api/orders/${encodeURIComponent(id)}`)
          const data = await res.json()
          if (res.ok && data) fetched.push(data)
        } catch {
          // Order may not exist or may not be readable; confirm step re-checks ownership.
        }
      }
      // Only orders belonging to the signed-in customer can be paid from here.
      if (mounted) setOrders(fetched.filter((o) => o.customerId === user.id))
    }
    load()
    return () => { mounted = false }
  }, [user])

  if (!user) {
    return (
      <div className="max-w-md mx-auto px-4 py-8 card">
        <h2 className="text-xl font-bold mb-2">Sign in to pay</h2>
        <p className="text-gray-600 mb-4">Please sign in as a customer to pay for your parcel(s).</p>
        <a href="/login" className="btn btn-primary">Sign in</a>
      </div>
    )
  }

  if (orders.length === 0) {
    return (
      <div className="max-w-md mx-auto px-4 py-8 card">
        <h2 className="text-xl font-bold text-gray-900 mb-2">Pay for your parcels</h2>
        <p className="text-gray-600">No orders to pay.</p>
      </div>
    )
  }

  const total = orders.reduce(
    (s, o) => s + ((o.balanceDue ?? 0) > 0 ? o.balanceDue! : o.amount),
    0
  )

  const pay = async () => {
    setPaying(true)
    setMessage(null)
    try {
      const res = await fetch('/api/payments/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderIds: orders.map((o) => o.id),
          razorpayPaymentId: `pay_mock_${Date.now()}`,
          razorpayOrderId: `order_mock_${Date.now()}`,
          razorpaySignature: 'sig_mock',
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Payment failed')
      setMessage({ kind: 'success', text: 'Payment successful!' })
      if (data.orders?.[0]?.orderNumber) {
        router.push(`/track/${data.orders[0].orderNumber}`)
        router.refresh()
      }
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'Payment failed' })
    } finally {
      setPaying(false)
    }
  }

  return (
    <div className="max-w-md mx-auto px-4 py-8 card">
      <h2 className="text-xl font-bold text-gray-900 mb-2">
        Pay for {orders.length === 1 ? 'your parcel' : orders.length + ' parcels'}
      </h2>
      <div className="space-y-4 mb-6">
        {orders.map((o) => {
          const due = (o.balanceDue ?? 0) > 0 ? o.balanceDue! : o.amount
          return (
            <div key={o.id} className="border-b pb-2 text-sm">
              <p className="text-gray-600">Order <span className="font-mono">{o.orderNumber}</span></p>
              {(o.balanceDue ?? 0) > 0 ? (
                <>
                  <p className="text-sm text-gray-600">Original amount <span className="font-bold">{formatMoney(o.amount)}</span></p>
                  <p className="text-sm text-red-700 font-bold">Balance due <span>{formatMoney(due)}</span></p>
                </>
              ) : (
                <p className="text-sm text-gray-600">Amount <span className="font-bold">{formatMoney(due)}</span></p>
              )}
            </div>
          )
        })}
        {orders.length > 1 && (
          <div className="bg-gray-50 p-3 rounded border border-gray-100">
            <p className="text-sm text-gray-600 flex justify-between">
              <span>Total</span>
              <span className="font-bold">{formatMoney(total)}</span>
            </p>
            <p className="text-xs text-gray-500">One mock Razorpay payment covers the whole batch.</p>
          </div>
        )}
        <p className="text-sm text-gray-600">Mode: <span className="font-mono text-xs">{mode === 'test' ? 'TEST (mock Razorpay)' : 'LIVE'}</span></p>
        <p className="text-sm text-gray-600">Accepted: UPI, cards, net banking.</p>
      </div>
      <button
        className="btn btn-primary w-full"
        onClick={pay}
        disabled={paying}
      >
        {paying ? 'Processing...' : 'Pay now'}
      </button>
      {message && (
        <div className={`mt-4 p-3 rounded ${message.kind === 'success' ? 'bg-green-50 text-green-800 border border-green-100' : 'bg-red-50 text-red-800 border border-red-100'}`}>
          {message.text}
        </div>
      )}
    </div>
  )
}
