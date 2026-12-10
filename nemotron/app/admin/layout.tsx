'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  return (
    <div className="min-h-full bg-gray-50">
      <nav className="border-b border-gray-200 bg-white">
        <div className="max-w-7xl mx-auto px-4">
          <div className="flex items-center justify-between h-16">
            <Link href="/admin" className="font-bold text-brand-600 tracking-tight flex items-center gap-2">
              <span className="text-xl">CB</span> <span>Admin</span>
            </Link>
            <div className="flex items-center gap-4">
              <Link href="/admin/orders" className="text-sm font-medium text-gray-600 hover:text-brand-600">Orders</Link>
              <Link href="/admin/rates" className="text-sm font-medium text-gray-600 hover:text-brand-600">Rates</Link>
              <Link href="/admin/payments" className="text-sm font-medium text-gray-600 hover:text-brand-600">Payments</Link>
              <Link href="/admin/notifications" className="text-sm font-medium text-gray-600 hover:text-brand-600">Notifications</Link>
              <Link href="/admin/customers" className="text-sm font-medium text-gray-600 hover:text-brand-600">Customers</Link>
              <Link href="/admin/agents" className="text-sm font-medium text-gray-600 hover:text-brand-600">Agents</Link>
              <button
                onClick={() => {
                  document.cookie = 'cb_session=; path=/; max-age=0'
                  router.push('/admin/login')
                  router.refresh()
                }}
                className="text-sm text-red-600 hover:underline"
              >
                Sign out
              </button>
            </div>
          </div>
        </div>
      </nav>
      <div className="max-w-7xl mx-auto px-4 py-6">{children}</div>
    </div>
  )
}
