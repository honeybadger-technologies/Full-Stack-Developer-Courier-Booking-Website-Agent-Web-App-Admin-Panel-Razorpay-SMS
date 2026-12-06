'use client';

import { useEffect, useState } from 'react';

interface Pickup {
  orderId: string;
  customerName: string;
  customerPhone: string;
  address: string;
  weightKg: number;
  status: string;
  mapLink: string;
}

export default function AgentPickupsPage() {
  const [pickups, setPickups] = useState<Pickup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // In production this fetches today's pickups for the signed-in agent
    // from Supabase. Sandbox mode: return demo data.
    setPickups([
      {
        orderId: 'ORD-PICKUP-001',
        customerName: 'Priya Sharma',
        customerPhone: '+91 98765 43210',
        address: '12 MG Road, Connaught Place, New Delhi 110001',
        weightKg: 1.5,
        status: 'pending',
        mapLink: 'https://maps.google.com/?q=28.6139,77.2090',
      },
      {
        orderId: 'ORD-PICKUP-002',
        customerName: 'Amit Patel',
        customerPhone: '+91 91234 56789',
        address: '45 Nehru Place, New Delhi 110019',
        weightKg: 0.8,
        status: 'pending',
        mapLink: 'https://maps.google.com/?q=28.5535,77.2610',
      },
      {
        orderId: 'ORD-PICKUP-003',
        customerName: 'Sneha Reddy',
        customerPhone: '+91 99887 76655',
        address: '88 Rajouri Garden, New Delhi 110027',
        weightKg: 2.3,
        status: 'pending',
        mapLink: 'https://maps.google.com/?q=28.6406,77.1055',
      },
    ]);
    setLoading(false);
  }, []);

  return (
    <div className="max-w-2xl mx-auto p-4 space-y-4">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Today's Pickups</h1>
          <p className="text-sm text-gray-600">
            {pickups.length} pickup(s) assigned to you today
          </p>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-md text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-gray-500">Loading pickups...</p>
      ) : pickups.length === 0 ? (
        <div className="p-8 bg-gray-50 border border-gray-200 rounded-md text-center">
          <p className="text-gray-500">No pickups scheduled for today.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {pickups.map((p) => (
            <div key={p.orderId} className="p-4 border border-gray-200 rounded-md bg-white">
              <div className="flex justify-between items-start mb-2">
                <div>
                  <h3 className="text-sm font-bold text-gray-900">{p.orderId}</h3>
                  <p className="text-sm text-gray-600">{p.customerName}</p>
                  <p className="text-xs text-gray-500">{p.customerPhone}</p>
                </div>
                <span
                  className="px-2 py-0.5 rounded-full text-xs font-semibold bg-yellow-100 text-yellow-700"
                >
                  {p.status.replace('_', ' ')}
                </span>
              </div>

              <div className="mb-3">
                <p className="text-xs font-semibold text-gray-500 uppercase">Address</p>
                <p className="text-sm">{p.address}</p>
                <a
                  href={p.mapLink}
                  className="text-xs text-blue-600 hover:underline"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open in map ↗
                </a>
              </div>

              <div className="flex justify-between items-center text-sm">
                <span className="text-gray-600">Weight: {p.weightKg} kg</span>
                <a
                  href={`/agent/pickup/${p.orderId}`}
                  className="text-sm text-blue-600 hover:underline font-medium"
                >
                  Start pickup →
                </a>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
