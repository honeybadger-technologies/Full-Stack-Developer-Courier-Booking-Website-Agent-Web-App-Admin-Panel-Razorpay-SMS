'use client';

import { useState, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

type Country = { code: string; label: string };

const COUNTRIES: Country[] = [
  { code: 'IN', label: 'India' },
  { code: 'US', label: 'United States' },
  { code: 'GB', label: 'United Kingdom' },
  { code: 'AE', label: 'UAE' },
  { code: 'SG', label: 'Singapore' },
  { code: 'CA', label: 'Canada' },
  { code: 'AU', label: 'Australia' },
];

export default function PriceCalculator() {
  const [weightKg, setWeightKg] = useState('0.5');
  const [country, setCountry] = useState('IN');
  const [customerId, setCustomerId] = useState('CUST-DEMO');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{
    basePaise: number;
    marginPaise: number;
    subtotalPaise: number;
    gstPaise: number;
    totalPaise: number;
    total: string;
  } | null>(null);
  const [booking, setBooking] = useState(false);
  const [bookedOrder, setBookedOrder] = useState<{ orderId: string; status: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const calculate = useCallback(async () => {
    const weight = parseFloat(weightKg);
    if (!weight || weight <= 0) {
      setError('Please enter a valid weight');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ weightKg: weight, country }),
      });

      if (!res.ok) {
        const err = await res.json();
        setError(err.error || 'Failed to calculate price');
        return;
      }

      const data = await res.json();
      setResult({
        basePaise: data.basePaise,
        marginPaise: data.marginPaise,
        subtotalPaise: data.subtotalPaise,
        gstPaise: data.gstPaise,
        totalPaise: data.totalPaise,
        total: data.total,
      });
    } catch {
      setError('Failed to calculate price. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [weightKg, country]);

  const book = useCallback(async () => {
    if (!result) {
      setError('Please calculate a price first');
      return;
    }

    setBooking(true);
    setError(null);

    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId,
          parcels: [{ weightKg: parseFloat(weightKg), qrCode: `QR-${Date.now()}` }],
          destinationCountry: country,
          marginPaise: result.marginPaise,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        setError(err.error || 'Failed to create order');
        return;
      }

      const data = await res.json();
      setBookedOrder({
        orderId: data.order.id,
        status: data.order.status,
      });
    } catch {
      setError('Failed to create order. Please try again.');
    } finally {
      setBooking(false);
    }
  }, [weightKg, country, customerId, result]);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Price Calculator</h1>
        <p className="text-sm text-gray-600">
          India Post rate + admin margin + 18% GST
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        <Card className="p-5">
          <div className="space-y-4">
            <div>
              <Label>Weight (kg)</Label>
              <Input
                type="number"
                step="0.1"
                min="0.1"
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                placeholder="0.5"
              />
            </div>

            <div>
              <Label>Destination country</Label>
              <select
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="block w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm ring-1 ring-inset ring-gray-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 sm:text-sm"
              >
                {COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <Label>Customer ID</Label>
              <Input
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
              />
            </div>

            <Button
              onClick={calculate}
              disabled={loading}
              className="w-full"
            >
              {loading ? 'Calculating...' : 'Calculate Price'}
            </Button>
          </div>
        </Card>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        {result && (
          <Card className="p-5">
            <div className="space-y-3">
              <div className="flex justify-between text-sm">
                <span className="text-gray-600">India Post base</span>
                <span className="font-mono">{result.basePaise / 100}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-600">Admin margin</span>
                <span className="font-mono">{result.marginPaise / 100}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-600">Subtotal</span>
                <span className="font-mono">{result.subtotalPaise / 100}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-600">GST (18%)</span>
                <span className="font-mono">{result.gstPaise / 100}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-gray-200">
                <span className="text-base font-bold text-gray-900">Total</span>
                <span className="text-lg font-bold text-blue-600">{result.total}</span>
              </div>
            </div>
          </Card>
        )}

        {result && !bookedOrder && (
          <div className="col-span-full">
            <Button
              onClick={book}
              disabled={booking}
              className="w-full bg-green-600 hover:bg-green-700"
            >
              {booking ? 'Booking...' : 'Book this shipment'}
            </Button>
          </div>
        )}

        {bookedOrder && (
          <Card className="p-4 border-green-200 bg-green-50">
            <h3 className="text-sm font-bold text-green-800 mb-1">Order created</h3>
            <p className="text-sm text-green-700">
              Order ID: <span className="font-mono">{bookedOrder.orderId}</span>
            </p>
            <p className="text-sm text-green-700">Status: {bookedOrder.status}</p>
          </Card>
        )}
      </div>
    </div>
  );
}

function Label({ children, ...props }: { children: React.ReactNode; className?: string }) {
  return (
    <label className="block text-sm font-medium text-gray-700 mb-1" {...props}>
      {children}
    </label>
  );
}
