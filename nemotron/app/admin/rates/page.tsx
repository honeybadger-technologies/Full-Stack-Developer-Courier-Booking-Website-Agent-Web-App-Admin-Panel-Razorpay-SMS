'use client';

import { useState } from 'react';

interface RateRow {
  country: string;
  baseRatePaise: number;
}

const DEFAULT_RATES: RateRow[] = [
  { country: 'IN', baseRatePaise: 12000 },
  { country: 'US', baseRatePaise: 45000 },
  { country: 'GB', baseRatePaise: 42000 },
  { country: 'AE', baseRatePaise: 38000 },
  { country: 'SG', baseRatePaise: 36000 },
  { country: 'CA', baseRatePaise: 44000 },
  { country: 'AU', baseRatePaise: 43000 },
  { country: 'OTHER', baseRatePaise: 50000 },
];

export default function AdminRatesPage() {
  const [rates, setRates] = useState<RateRow[]>(DEFAULT_RATES);
  const [marginPaise, setMarginPaise] = useState('5000');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const saveRates = async () => {
    setLoading(true);
    setError(null);

    try {
      // Validate all rates
      for (const r of rates) {
        if (!r.baseRatePaise || r.baseRatePaise < 0) {
          setError(`Invalid rate for ${r.country}`);
          return;
        }
      }

      const margin = parseInt(marginPaise, 10);
      if (isNaN(margin) || margin < 0) {
        setError('Margin must be a non-negative number');
        return;
      }

      // Sandbox: simulate saving to database
      setSuccess(
        `Rate tables and margin (${Math.floor(margin / 100)}.${(margin % 100).toString().padStart(2, '0')}) saved.`,
      );
    } catch {
      setError('Failed to save rates. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto p-4 space-y-4">
      <div>
        <h1 className="text-xl font-bold text-gray-900">Rate Tables</h1>
        <p className="text-sm text-gray-600">
          India Post base rates per 0.5 kg slab + admin margin
        </p>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-md text-sm text-red-700">
          {error}
        </div>
      )}

      {success && (
        <div className="p-3 bg-green-50 border border-green-200 rounded-md text-sm text-green-700">
          {success}
        </div>
      )}

      <div className="overflow-hidden rounded-md border border-gray-200">
        <table className="w-full text-sm text-left">
          <thead>
            <tr className="bg-gray-50 border-b border-gray-200">
              <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Destination</th>
              <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase text-right">Base rate (per 0.5 kg)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {rates.map((r, i) => (
              <tr key={r.country} className="hover:bg-gray-50">
                <td className="px-4 py-3 font-mono">{r.country}</td>
                <td className="px-4 py-3 text-right">
                  <input
                    type="number"
                    value={r.baseRatePaise}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10) || 0;
                      const next = [...rates];
                      next[i] = { ...next[i], baseRatePaise: val };
                      setRates(next);
                    }}
                    className="w-full px-2 py-1 border border-gray-300 rounded text-right text-sm"
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-4 p-4 bg-gray-50 border border-gray-200 rounded-md">
        <div className="flex items-center justify-between mb-3">
          <div>
            <p className="text-sm font-medium text-gray-900">Admin margin</p>
            <p className="text-xs text-gray-500">
              Added to every customer quote (fixed amount per order)
            </p>
          </div>
        </div>
        <div className="flex items-end gap-2">
          <input
            type="number"
            value={marginPaise}
            onChange={(e) => setMarginPaise(e.target.value)}
            className="w-32 px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
          <span className="text-gray-500">paise per order</span>
        </div>
        <p className="text-xs text-gray-500 mt-2">
          Example: margin ₹50.00 on a ₹450.00 US shipment → customer pays ₹450.00 + ₹50.00 + 18% GST
        </p>
      </div>

      <button
        onClick={saveRates}
        disabled={loading}
        className="w-full px-4 py-2 bg-blue-600 text-white rounded-md font-medium disabled:opacity-50 disabled:cursor-not-allowed hover:bg-blue-700 transition-colors"
      >
        {loading ? 'Saving...' : 'Save rate tables & margin'}
      </button>

      <p className="text-xs text-gray-500 text-center">
        Rates are per 0.5 kg slab. GST (18%) is calculated on (base + margin).
      </p>
    </div>
  );
}
