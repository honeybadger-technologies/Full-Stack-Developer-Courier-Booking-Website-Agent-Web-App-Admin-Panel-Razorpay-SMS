'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';

export default function LoginPage() {
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const requestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch('/api/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone }),
      });

      if (!res.ok) {
        const err = await res.json();
        setError(err.error || 'Failed to send OTP');
        return;
      }

      setStep('otp');
      setSuccess('OTP sent to your phone');
    } catch {
      setError('Failed to send OTP. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const verifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, otp }),
      });

      if (!res.ok) {
        const err = await res.json();
        setError(err.error || 'Invalid OTP');
        return;
      }

      setSuccess('Signed in successfully');
    } catch {
      setError('Failed to verify OTP. Please try again.');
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
        <h2 className="mt-4 text-2xl font-bold text-gray-900">Sign in</h2>
        <p className="text-sm text-gray-600">
          We'll send an OTP to your phone number
        </p>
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
        <form onSubmit={step === 'phone' ? requestOtp : verifyOtp} className="p-6 space-y-4">
          {step === 'phone' ? (
            <>
              <div>
                <Label>Phone number</Label>
                <Input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                />
              </div>
              <Button
                type="submit"
                disabled={loading || !phone}
                className="w-full"
              >
                {loading ? 'Sending...' : 'Send OTP'}
              </Button>
            </>
          ) : (
            <>
              <div>
                <Label>OTP</Label>
                <Input
                  type="text"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  maxLength={6}
                  placeholder="123456"
                />
              </div>
              <Button
                type="submit"
                disabled={loading || otp.length !== 6}
                className="w-full"
              >
                {loading ? 'Verifying...' : 'Verify OTP'}
              </Button>
              <Button
                type="button"
                onClick={() => setStep('phone')}
                variant="outline"
                className="w-full"
              >
                Change phone number
              </Button>
            </>
          )}
        </form>
      </Card>

      <p className="mt-6 text-xs text-gray-500 text-center">
        OTP flow is sandbox/test mode. In production this integrates with MSG91 DLT-approved templates.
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

import Link from 'next/link';
