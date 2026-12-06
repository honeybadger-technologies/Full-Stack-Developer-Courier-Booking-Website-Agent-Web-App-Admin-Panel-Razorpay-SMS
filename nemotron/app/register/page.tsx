'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import Link from 'next/link';

export default function RegisterPage() {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const register = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, phone, email }),
      });

      if (!res.ok) {
        const err = await res.json();
        setError(err.error || 'Registration failed');
        return;
      }

      setSuccess('Account created. You can now sign in.');
      setName('');
      setPhone('');
      setEmail('');
    } catch {
      setError('Registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto py-12 px-4 sm:px-6 lg:px-8">
      <div className="text-center mb-8">
        <Link href="/" className="flex items-center gap-2">
          <span className="text-xl font-bold text-blue-600">HB</span>
          <span className="font-bold text-gray-900 tracking-tight">CourierBooking</span>
        </Link>
        <h2 className="mt-4 text-2xl font-bold text-gray-900">Create account</h2>
        <p className="text-sm text-gray-600">Join our courier platform</p>
      </div>

      {success && (
        <div className="mb-6 rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-700">
          {success}
        </div>
      )}

      {error && (
        <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      <Card>
        <form onSubmit={register} className="p-6 space-y-4">
          <div>
            <Label>Full name</Label>
            <Input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Rahul Sharma"
            />
          </div>

          <div>
            <Label>Phone number</Label>
            <Input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
            />
          </div>

          <div>
            <Label>Email address</Label>
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="rahul@example.com"
            />
          </div>

          <Button
            type="submit"
            disabled={loading || !name || !phone || !email}
            className="w-full"
          >
            {loading ? 'Creating...' : 'Create account'}
          </Button>
        </form>
      </Card>

      <p className="mt-6 text-center text-gray-600">
        Already have an account?{' '}
        <Link href="/login" className="font-medium text-blue-600 hover:text-blue-500">
          Sign in
        </Link>
      </p>

      <p className="text-xs text-gray-500 text-center">
        Registration is sandbox/test mode. No real accounts are created.
      </p>
    </div>
  );
}

function Label({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <label className={`block text-sm font-medium text-gray-700 mb-1 ${className || ''}`}>
      {children}
    </label>
  );
}
