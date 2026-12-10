'use client'

import { useEffect, useState } from 'react'
import { useSession } from '@/components/useSession'
import { useRouter } from 'next/navigation'
import { formatMoney } from '@/lib/currency'
import { type Order } from '@/lib/store'

export default function PayPage({ params }: { params: Promise<{ orderId: string }> }) {
  const { user } = useSession()
  const router = useRouter()
  const [orderId, setOrderId] = useState('')
  const [order, setOrder] = useState<Order | null>(null)
  const [mode] = useState<'test' | 'live'>('test')
  const [paying, setPaying] = useState(false)
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)

  useEffect(() => {
    let mounted = true
    params.then((p) => {
      if (!mounted) return
      setOrderId(p.orderId)
      fetch(`/api/orders/${encodeURIComponent(p.orderId)}`)
        .then((r) => r.json())
        .then((data) => { if (mounted) setOrder(data) })
    })
    return () => { mounted = false }
  }, [params])

  if (!user) {
    return (
      <div className="max-w-md mx-auto px-4 py-8 card">
        <h2 className="text-xl font-bold mb-2">Sign in to pay</h2>
        <a href="/login" className="btn btn-primary">Sign in</a>
      </div>
    )
  }

  const pay = async () => {
    if (!orderId) return
    setPaying(true)
    setMessage(null)
    try {
      const res = await fetch('/api/payments/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId,
          razorpayPaymentId: `pay_mock_${Date.now()}`,
          razorpayOrderId: `order_mock_${Date.now()}`,
          razorpaySignature: 'sig_mock',
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Payment failed')
      setMessage({ kind: 'success', text: 'Payment successful!' })
      if (order) setOrder({ ...order, paymentStatus: 'paid' })
      const paidOrder = data.order as Order | undefined
      if (paidOrder?.orderNumber) {
        router.push(`/track/${paidOrder.orderNumber}`)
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
      <h2 className="text-xl font-bold text-gray-900 mb-2">Pay for your parcel</h2>
      {order && (
        <div className="space-y-4 mb-6">
          <p className="text-sm text-gray-600">Order <span className="font-mono">{order.orderNumber}</span></p>
          {order.balanceDue && order.balanceDue > 0 ? (
            <>
              <p className="text-sm text-gray-600">Original amount <span className="font-bold">{formatMoney(order.amount)}</span></p>
              <p className="text-sm text-red-700 font-bold">Balance due <span>{formatMoney(order.balanceDue)}</span></p>
              <p className="text-sm text-gray-600">Pay the balance due to clear the order.</p>
            </>
          ) : (
            <p className="text-sm text-gray-600">Amount <span className="font-bold">{formatMoney(order.amount)}</span></p>
          )}
          <p className="text-sm text-gray-600">Mode: <span className="font-mono text-xs">{mode === 'test' ? 'TEST (mock Razorpay)' : 'LIVE'}</span></p>
          <p className="text-sm text-gray-600">Accepted: UPI, cards, net banking.</p>
        </div>
      )}
      <button
        className="btn btn-primary w-full"
        onClick={pay}
        disabled={paying || !order}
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
