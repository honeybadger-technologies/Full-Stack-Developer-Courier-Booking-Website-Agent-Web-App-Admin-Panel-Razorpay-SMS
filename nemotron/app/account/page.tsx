'use client'

import { useEffect, useState } from 'react'
import { useSession } from '@/components/useSession'
import { useRouter } from 'next/navigation'
import { formatMoney } from '@/lib/currency'
import { type Order } from '@/lib/store'

export default function AccountPage() {
  const { user, loading } = useSession()
  const router = useRouter()
  const [orders, setOrders] = useState<Order[]>([])
  const [, setOrdersLoading] = useState(false)

  const unpaidOrders = orders.filter((o) => o.paymentStatus !== 'paid' || (o.balanceDue ?? 0) > 0)
  const unpaidOrderNumbers = unpaidOrders.map((o) => o.orderNumber)
  const unpaidTotal = unpaidOrders.reduce((s, o) => s + ((o.balanceDue ?? 0) > 0 ? o.balanceDue! : o.amount), 0)

  useEffect(() => {
    if (loading || !user) return
    let mounted = true
    const loadOrders = async () => {
      setOrdersLoading(true)
      try {
        const res = await fetch(`/api/orders?customerId=${user.id}`)
        const data = await res.json()
        if (mounted) setOrders(Array.isArray(data) ? data : [])
      } finally {
        if (mounted) setOrdersLoading(false)
      }
    }
    loadOrders()
    return () => { mounted = false }
  }, [user?.id, loading])

  if (loading) return <div className="max-w-4xl mx-auto px-4 py-8">Loading...</div>
  if (!user) return <div className="max-w-md mx-auto px-4 py-8 card"><p>Please <a href="/login">sign in</a>.</p></div>

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-bold text-gray-900">Your account</h2>
        <div className="flex items-center gap-2">
          <span className="text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded">{user.role}</span>
          <button
            onClick={() => {
              document.cookie = 'cb_session=; path=/; max-age=0'
              router.push('/login')
              router.refresh()
            }}
            className="btn btn-outline"
          >
            Sign out
          </button>
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
        <div className="card p-4">
          <p className="text-sm text-gray-600">Name</p>
          <p className="font-medium">{user.name}</p>
        </div>
        <div className="card p-4">
          <p className="text-sm text-gray-600">Email</p>
          <p className="font-medium">{user.email}</p>
        </div>
      </div>
      <div className="card">
        <h3 className="font-semibold mb-4">Booking history</h3>
        {orders.length === 0 ? (
          <p className="text-gray-600">No bookings yet.</p>
        ) : (
          <>
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-sm font-semibold text-gray-600">Unpaid orders</h4>
              {unpaidOrderNumbers.length > 0 && (
                <a href={`/pay?orders=${unpaidOrderNumbers.join(',')}`} className="btn btn-primary text-sm">
                  Pay all unpaid ({formatMoney(unpaidTotal)})
                </a>
              )}
            </div>
            <table>
              <thead>
                <tr>
                  <th>Order</th><th>Destination</th><th>Weight</th><th>Amount</th><th>Payment</th><th>Status</th><th>Track</th><th>Pay</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => {
                  const due = (o.balanceDue ?? 0) > 0 ? o.balanceDue! : o.amount
                  const unpaid = o.paymentStatus !== 'paid' || (o.balanceDue ?? 0) > 0
                  // An order with an outstanding balance is not "paid" until
                  // the balance is settled, even if its status was paid before.
                  const paymentLabel = (o.balanceDue ?? 0) > 0 ? 'Balance due' : o.paymentStatus
                  return (
                    <tr key={o.id}>
                      <td className="font-mono">{o.orderNumber}</td>
                      <td>{o.destinationCountry}</td>
                      <td>{o.weightKg} kg</td>
                      <td>{formatMoney(o.amount)}</td>
                      <td>{paymentLabel}</td>
                      <td>{o.status.replace(/_/g, ' ')}</td>
                      <td>
                        <a href={`/track/${o.orderNumber}`} className="text-brand-600 text-sm underline">Track</a>{' '}
                        {o.paymentStatus === 'paid' && (
                          <a href={`/api/print/invoice/${o.orderNumber}`} className="text-brand-600 text-sm underline">Invoice</a>
                        )}
                      </td>
                      <td>
                        {unpaid ? (
                          <a href={`/pay/${o.orderNumber}`} className="text-brand-600 text-sm underline">
                            Pay {formatMoney(due)}
                          </a>
                        ) : (
                          <span className="text-green-700 text-sm">Paid</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </>
        )}
      </div>
    </div>
  )
}
