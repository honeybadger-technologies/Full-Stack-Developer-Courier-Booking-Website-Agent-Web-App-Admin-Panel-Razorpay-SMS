'use client';

import { useEffect, useState } from 'react';

interface StickerOrder {
  id: string;
  customerName: string;
  address: string;
  destinationCountry: string;
  weightKg: number;
  qrCode: string;
  status: string;
}

export default function AdminStickersPage() {
  const [orders, setOrders] = useState<StickerOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  useEffect(() => {
    // Sandbox demo data. In production this fetches from Supabase.
    setOrders([
      {
        id: 'ORD-DEMO-001',
        customerName: 'Rahul Sharma',
        address: '12 MG Road, Connaught Place, New Delhi 110001',
        destinationCountry: 'US',
        weightKg: 1.0,
        qrCode: 'QR-001',
        status: 'delivered',
      },
      {
        id: 'ORD-DEMO-002',
        customerName: 'Priya Singh',
        address: '45 Nehru Place, New Delhi 110019',
        destinationCountry: 'GB',
        weightKg: 0.5,
        qrCode: 'QR-002',
        status: 'shipped',
      },
      {
        id: 'ORD-PICKUP-001',
        customerName: 'Amit Patel',
        address: '88 Rajouri Garden, New Delhi 110027',
        destinationCountry: 'IN',
        weightKg: 1.5,
        qrCode: 'QR-003',
        status: 'picked_up',
      },
    ]);
    setLoading(false);
  }, []);

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAll = () => {
    setSelected(new Set(orders.map((o) => o.id)));
  };

  const printStickers = () => {
    const sel = orders.filter((o) => selected.has(o.id));
    if (sel.length === 0) return;
    // In production this would generate A6 PDF labels for printing
    if (typeof window !== 'undefined') {
      window.print();
    }
  };

  return (
    <div className="max-w-4xl mx-auto p-4 space-y-4">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Print Stickers</h1>
          <p className="text-sm text-gray-600">
            A6 labels with order ID, receiver address, package info and QR
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={selectAll}
            className="px-3 py-1 text-xs border border-gray-300 rounded-md hover:bg-gray-50"
          >
            Select all
          </button>
          <button
            onClick={printStickers}
            disabled={selected.size === 0}
            className="px-4 py-2 bg-blue-600 text-white rounded-md font-medium disabled:opacity-50 disabled:cursor-not-allowed hover:bg-blue-700 transition-colors"
          >
            Print {selected.size} sticker(s)
          </button>
        </div>
      </div>

      {loading ? (
        <p className="text-gray-500">Loading orders...</p>
      ) : (
        <div className="overflow-hidden rounded-md border border-gray-200">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase w-8">
                  <input
                    type="checkbox"
                    checked={selected.size === orders.length && orders.length > 0}
                    onChange={selectAll}
                    className="rounded"
                  />
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Order ID</th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Customer</th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Address</th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Weight</th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">QR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {orders.map((o) => (
                <tr key={o.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      checked={selected.has(o.id)}
                      onChange={() => toggleSelect(o.id)}
                      className="rounded"
                    />
                  </td>
                  <td className="px-4 py-3 font-mono">{o.id}</td>
                  <td className="px-4 py-3">{o.customerName}</td>
                  <td className="px-4 py-3">{o.address}</td>
                  <td className="px-4 py-3 font-mono">{o.weightKg} kg</td>
                  <td className="px-4 py-3 font-mono text-xs">{o.qrCode}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* A6 sticker preview (printable) */}
      {selected.size > 0 && (
        <div className="mt-6">
          <h2 className="text-lg font-bold text-gray-900 mb-3">Sticker preview</h2>
          <p className="text-xs text-gray-500 mb-3">
            Each sticker is A6 (105×148 mm). Print at 100% scale.
          </p>
          <div className="grid gap-4 md:grid-cols-2">
            {orders
              .filter((o) => selected.has(o.id))
              .map((o) => (
                <div
                  key={o.id}
                  className="border-2 border-black p-3 bg-white"
                  style={{
                    width: '105mm',
                    minHeight: '148mm',
                    breakInside: 'avoid',
                  }}
                >
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <h2 className="text-xs font-bold text-black uppercase tracking-wider">
                        Courier Booking Platform
                      </h2>
                      <p className="text-[10px] text-gray-600">
                        Delhi NCR, India
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] font-mono font-bold">{o.id}</p>
                      <p className="text-[9px] text-gray-500">Order ID</p>
                    </div>
                  </div>
                  <div className="border-t border-black pt-2 mb-2">
                    <p className="text-xs font-bold text-black mb-1">To:</p>
                    <p className="text-[11px] text-black">{o.customerName}</p>
                    <p className="text-[10px] text-gray-700">{o.address}</p>
                    <p className="text-[10px] text-gray-700">{o.destinationCountry}</p>
                  </div>
                  <div className="flex items-end justify-between">
                    <div>
                      <p className="text-[10px] font-bold text-black mb-0.5">
                        Weight: {o.weightKg} kg
                      </p>
                      <p className="text-[9px] text-gray-500">
                        Status: {o.status.replace('_', ' ')}
                      </p>
                    </div>
                    <div className="text-center">
                      <div className="border border-black p-1 bg-white inline-block">
                        <p className="text-[8px] font-mono font-bold">{o.qrCode}</p>
                        <p className="text-[7px] text-gray-500">Scan for tracking</p>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
          </div>
          <button
            onClick={window.print}
            className="mt-4 px-4 py-2 bg-blue-600 text-white rounded-md font-medium hover:bg-blue-700 transition-colors"
          >
            Print stickers (Ctrl+P)
          </button>
        </div>
      )}
    </div>
  );
}
