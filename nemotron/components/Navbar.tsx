'use client'

import Link from 'next/link'
import { useSession } from '@/components/useSession'

const NAV = [
  { href: '/', label: 'Price' },
  { href: '/book', label: 'Book' },
  { href: '/track', label: 'Track' },
  { href: '/account', label: 'Account' },
]

export default function Navbar({ role }: { role?: string }) {
  return (
    <nav className="sticky top-0 z-20 border-b border-gray-200 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          <div className="flex items-center gap-2">
            <span className="font-bold text-brand-600 tracking-tight">CB</span>
            <span className="font-semibold text-gray-900">Delhi Courier</span>
          </div>
          <div className="hidden md:flex items-center gap-6 text-sm font-medium">
            {NAV.map((item) => (
              <Link key={item.href} href={item.href} className="text-gray-600 hover:text-brand-600 hover:border-brand-600 border-b-2 border-transparent pb-4 transition">
                {item.label}
              </Link>
            ))}
          </div>
          <div className="flex items-center gap-3">
            {role ? (
              <>
                <span className="text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded">{role}</span>
                <button
                  onClick={() => {
                    document.cookie = 'cb_session=; path=/; max-age=0'
                    window.location.href = '/login'
                  }}
                  className="text-sm text-gray-600 hover:text-red-600 underline"
                >
                  Sign out
                </button>
              </>
            ) : (
              <Link href="/login" className="btn btn-outline">Sign in</Link>
            )}
          </div>
        </div>
      </div>
    </nav>
  )
}
