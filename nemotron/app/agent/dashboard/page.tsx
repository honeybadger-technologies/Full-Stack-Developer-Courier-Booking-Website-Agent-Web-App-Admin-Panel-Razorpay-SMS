'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { type Order } from '@/lib/store'

const STATUS_LABEL: Record<string, string> = {
  scheduled: 'Scheduled',
  picked_up: 'Picked up',
  handed_to_office: 'Handed to office',
  completed: 'Completed',
}

type PickupView = {
  id: string
  order?: Order
  orderNumber: string
  receiverName: string
  receiverAddress: string
  weightKg: number
  status: string
}

export default function AgentDashboardPage() {
  const [pickups, setPickups] = useState<PickupView[]>([])
  const [loading, setLoading] = useState(true)
  const router = useRouter()

  const signOut = async () => {
    await fetch('/api/logout', { method: 'POST' })
    router.push('/login')
    router.refresh()
  }

  useEffect(() => {
    let mounted = true
    fetch('/api/pickups')
      .then((r) => r.json())
      .then((data) => {
        if (!mounted) return
        setPickups(Array.isArray(data) ? data : [])
        setLoading(false)
      })
      .catch(() => setLoading(false))
    return () => { mounted = false }
  }, [])

  if (loading) return <div className="max-w-4xl mx-auto px-4 py-8">Loading pickups...</div>

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-bold text-gray-900">Today&apos;s pickups</h2>
        <button onClick={signOut} className="btn btn-outline text-sm">Sign out</button>
      </div>
      {pickups.length === 0 ? (
        <div className="card p-8 text-center">
          <p className="text-gray-600">No pickups assigned today.</p>
        </div>
      ) : (
        <div className="card">
          <table>
            <thead>
              <tr>
                <th>Order</th><th>Receiver</th><th>Address</th><th>Weight</th><th>Status</th><th>Action</th>
              </tr>
            </thead>
            <tbody>
              {pickups.map((o) => (
                <tr key={o.id}>
                  <td className="font-mono">{o.order?.orderNumber}</td>
                  <td>{o.order?.receiverName}</td>
                  <td className="max-w-[300px] truncate">{o.order?.receiverAddress}</td>
                  <td>{o.order?.weightKg} kg</td>
                  <td>
                    <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold border ${statusColor(o.status)}`}>
                      {STATUS_LABEL[o.status] || o.status}
                    </span>
                  </td>
                  <td>
                    <a href={`/agent/pickup/${o.id}`} className="btn btn-outline text-sm">Open</a>
                    &nbsp;
                    <a href={`https://maps.google.com/?q=${encodeURIComponent(o.receiverAddress)}`} target="_blank" rel="noopener" className="text-sm text-brand-600 underline">Map</a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function statusColor(status: string): string {
  const map: Record<string, string> = {
    scheduled: 'bg-blue-50 text-blue-700 border-blue-100',
    picked_up: 'bg-blue-50 text-blue-700 border-blue-100',
    handed_to_office: 'bg-amber-50 text-amber-700 border-amber-100',
    completed: 'bg-green-50 text-green-700 border-green-100',
  }
  return map[status] || 'bg-gray-50 text-gray-700 border-gray-100'
}
