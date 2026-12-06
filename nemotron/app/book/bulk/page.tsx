'use client';

import { useState } from 'react';

interface ParcelRow {
  weightKg: number;
  destinationCountry: string;
  qrCode: string;
}

export default function BulkBookingPage() {
  const [file, setFile] = useState<File | null>(null);
  const [parcels, setParcels] = useState<ParcelRow[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);
  const [customerId, setCustomerId] = useState('CUST-DEMO');
  const [marginPaise, setMarginPaise] = useState('5000');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ created: number; orderIds: string[] } | null>(null);

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] ?? null;
    setFile(f);
    setParseError(null);
    setResult(null);

    if (!f) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target?.result as string;
      try {
        const rows = parseCsv(text);
        setParcels(rows);
      } catch {
        setParseError('Failed to parse file. Expected CSV with columns: weightKg,destinationCountry,qrCode');
      }
    };
    reader.readAsText(f);
  };

  const parseCsv = (text: string): ParcelRow[] => {
    const lines = text.trim().split('\n');
    if (lines.length < 2) throw new Error('File must have a header row and at least one data row');

    const header = lines[0].split(',').map((h) => h.trim().toLowerCase());
    const weightIdx = header.indexOf('weightkg');
    const countryIdx = header.indexOf('destinationcountry');
    const qrIdx = header.indexOf('qrcode');

    if (weightIdx < 0 || countryIdx < 0 || qrIdx < 0) {
      throw new Error('Header must contain: weightKg, destinationCountry, qrCode');
    }

    const parcels: ParcelRow[] = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(',').map((c) => c.trim());
      const weight = parseFloat(cols[weightIdx]);
      const country = cols[countryIdx];
      const qrCode = cols[qrIdx];

      if (!weight || weight <= 0) throw new Error(`Row ${i + 1}: invalid weightKg`);
      if (!country) throw new Error(`Row ${i + 1}: missing destinationCountry`);
      if (!qrCode) throw new Error(`Row ${i + 1}: missing qrCode`);

      parcels.push({ weightKg: weight, destinationCountry: country, qrCode });
    }

    return parcels;
  };

  const bookBulk = async () => {
    if (parcels.length === 0) {
      setError('No parcels to book');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const margin = parseInt(marginPaise, 10) || 0;
      const orderIds: string[] = [];

      // Create one order per parcel (or group by customer/destination)
      for (const parcel of parcels) {
        const res = await fetch('/api/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            customerId,
            parcels: [parcel],
            destinationCountry: parcel.destinationCountry,
            marginPaise: margin,
          }),
        });

        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.error || 'Failed to create order');
        }

        const data = await res.json();
        orderIds.push(data.order.id);
      }

      setResult({ created: orderIds.length, orderIds });
    } catch {
      setError('Bulk booking failed. Please check your file and try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto p-4 space-y-4">
      <div>
        <h1 className="text-xl font-bold text-gray-900">Bulk Booking (Excel Upload)</h1>
        <p className="text-sm text-gray-600">
          Upload a CSV with columns: weightKg, destinationCountry, qrCode
        </p>
      </div>

      {parseError && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-md text-sm text-red-700">
          {parseError}
        </div>
      )}

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-md text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="space-y-3">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            CSV file
          </label>
          <input
            type="file"
            accept=".csv,.txt"
            onChange={handleFile}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Customer ID
          </label>
          <input
            value={customerId}
            onChange={(e) => setCustomerId(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Admin margin (paise)
          </label>
          <input
            type="number"
            value={marginPaise}
            onChange={(e) => setMarginPaise(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
        </div>

        {parcels.length > 0 && (
          <div className="p-3 bg-gray-50 border border-gray-200 rounded-md">
            <p className="text-sm font-medium text-gray-900 mb-2">
              {parcels.length} parcel(s) to book:
            </p>
            <ul className="text-xs text-gray-600 space-y-1 max-h-32 overflow-y-auto">
              {parcels.map((p, i) => (
                <li key={i} className="flex justify-between">
                  <span>{p.qrCode}</span>
                  <span>{p.weightKg} kg → {p.destinationCountry}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <button
          onClick={bookBulk}
          disabled={loading || parcels.length === 0}
          className="w-full px-4 py-2 bg-blue-600 text-white rounded-md font-medium disabled:opacity-50 disabled:cursor-not-allowed hover:bg-blue-700 transition-colors"
        >
          {loading ? 'Booking...' : `Book ${parcels.length} shipment(s)`}
        </button>
      </div>

      {result && (
        <div className="p-4 bg-green-50 border border-green-200 rounded-md">
          <h3 className="text-sm font-bold text-green-800 mb-1">
            Bulk booking complete
          </h3>
          <p className="text-sm text-green-700">
            {result.created} order(s) created
          </p>
          <ul className="text-xs text-green-700 mt-2 space-y-1 font-mono">
            {result.orderIds.map((id) => (
              <li key={id}>{id}</li>
            ))}
          </ul>
        </div>
      )}

      <p className="text-xs text-gray-500 text-center">
        Example CSV:{' '}
        <br />
        weightKg,destinationCountry,qrCode<br />
        1.0,US,QR-001<br />
        0.5,IN,QR-002<br />
        2.0,GB,QR-003
      </p>
    </div>
  );
}
