'use client'

import { useEffect, useState } from 'react'
import { type Notification } from '@/lib/store'

export default function AdminNotificationsPage() {
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let mounted = true
    fetch('/api/notifications')
      .then((r) => r.json())
      .then((data) => {
        if (!mounted) return
        setNotifications(Array.isArray(data) ? data : [])
        setLoading(false)
      })
      .catch(() => setLoading(false))
    return () => { mounted = false }
  }, [])

  if (loading) return <div className="max-w-4xl mx-auto px-4 py-8">Loading notifications...</div>

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <h2 className="text-xl font-bold text-gray-900 mb-6">Notifications sent</h2>
      <div className="card overflow-auto">
        <table>
          <thead>
            <tr>
              <th>Time</th><th>Channel</th><th>To</th><th>Event</th><th>Status</th><th>Message</th>
            </tr>
          </thead>
          <tbody>
            {notifications.length === 0 ? (
              <tr><td colSpan={6} className="text-gray-600 p-4">No notifications sent yet.</td></tr>
            ) : (
              notifications.map((n) => (
                <tr key={n.id}>
                  <td className="font-mono text-xs">{new Date(n.createdAt).toLocaleString()}</td>
                  <td className="text-xs">{n.channel}</td>
                  <td className="text-xs font-mono">{n.to}</td>
                  <td className="text-xs">{n.event}</td>
                  <td className="text-xs">{n.status}</td>
                  <td className="text-xs text-gray-600">{n.message}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
