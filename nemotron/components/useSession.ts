'use client'

import { useEffect, useState } from 'react'

export function useSession() {
  const [user, setUser] = useState<{ id: string; email: string; name: string; role: string } | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let mounted = true
    fetch('/api/auth/session')
      .then((r) => r.json())
      .then((data) => {
        if (!mounted) return
        setLoading(false)
        setUser(data.authenticated ? data.user : null)
      })
      .catch(() => {
        if (!mounted) return
        setLoading(false)
        setUser(null)
      })
    return () => { mounted = false }
  }, [])

  return { user, loading }
}

export function useAuth() {
  const { user, loading } = useSession()
  const isCustomer = user?.role === 'customer'
  const isAgent = user?.role === 'agent'
  const isAdmin = user?.role === 'admin'
  return { user, loading, isCustomer, isAgent, isAdmin }
}

export function hasRole(role: string, allowed: string[]): boolean {
  return allowed.includes(role)
}
