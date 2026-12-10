'use client'

import { useState } from 'react'

export default function AgentLoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setError('')
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, role: 'agent' }),
      })
      if (!res.ok) throw new Error('Invalid email or password')
      window.location.href = '/agent/dashboard'
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="max-w-md mx-auto px-4 py-8 card">
      <h2 className="text-xl font-bold text-gray-900 mb-2">Pickup agent sign in</h2>
      <p className="text-gray-600 mb-6">Demo: any email with password <code className="font-mono text-xs">password</code></p>
      {error && <div className="mb-4 p-2 rounded bg-red-50 text-red-700 text-sm border border-red-100">{error}</div>}
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="label" htmlFor="agent-login-email">Email</label>
          <input className="input" id="agent-login-email" required type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="agent-login-password">Password</label>
          <input className="input" id="agent-login-password" required type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <button className="btn btn-primary w-full" disabled={submitting}>
          {submitting ? 'Signing in...' : 'Sign in'}
        </button>
      </form>
    </div>
  )
}
