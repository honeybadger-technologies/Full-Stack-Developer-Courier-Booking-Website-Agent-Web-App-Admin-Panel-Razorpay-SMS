'use client';

import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

const NAV_ITEMS = [
  { href: '/', label: 'Home' },
  { href: '/book', label: 'Book' },
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/login', label: 'Login' },
  { href: '/register', label: 'Register' },
  { href: '/agent/login', label: 'Agent Login' },
  { href: '/admin/login', label: 'Admin Login' },
]

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const pathname = usePathname()
  const router = useRouter()

  return (
    <html lang="en">
      <body className="bg-gray-50 text-gray-900 antialiased">
        <nav className="sticky top-0 z-40 bg-white border-b border-gray-200">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex justify-between h-16 items-center">
              <Link href="/" className="flex items-center gap-2">
                <span className="text-xl font-bold text-blue-600">HB</span>
                <span className="font-bold text-gray-900 tracking-tight">CourierBooking</span>
              </Link>
              <div className="hidden md:flex items-center gap-6">
                {NAV_ITEMS.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`text-sm font-medium transition-colors ${
                      pathname === item.href
                        ? 'text-blue-600'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    {item.label}
                  </Link>
                ))}
              </div>
              <div className="flex items-center gap-3">
                <Link
                  href="/book"
                  className="hidden sm:inline-flex items-center justify-center px-4 py-2 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700"
                >
                  Book Shipment
                </Link>
                <Button variant="outline" size="sm" onClick={() => router.push('/login')}>
                  Sign in
                </Button>
              </div>
            </div>
          </div>
        </nav>

        <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {children}
        </main>

        <footer className="mt-12 pt-8 pb-12 border-t border-gray-200 bg-white">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <p className="text-xs text-gray-500 text-center">
              Nemotron Courier Booking Platform — Benchmark Attempt #6
              &nbsp;|&nbsp; Sandbox/test mode only
            </p>
          </div>
        </footer>
      </body>
    </html>
  )
}
