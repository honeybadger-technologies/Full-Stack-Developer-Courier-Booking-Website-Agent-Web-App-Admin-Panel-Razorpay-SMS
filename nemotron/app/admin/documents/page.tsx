'use client';

import { useEffect, useState } from 'react';

interface CustomsOrder {
  id: string;
  customerName: string;
  address: string;
  destinationCountry: string;
  weightKg: number;
  qrCode: string;
  contents: string;
  valueInr: number;
}

export default function AdminCustomsPage() {
  const [orders, setOrders] = useState<CustomsOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  useEffect(() => {
    setOrders([
      {
        id: 'ORD-DEMO-001',
        customerName: 'Rahul Sharma',
        address: '12 MG Road, Connaught Place, New Delhi 110001',
        destinationCountry: 'US',
        weightKg: 1.0,
        qrCode: 'QR-001',
        contents: 'Books and documents',
        valueInr: 95000,
      },
      {
        id: 'ORD-DEMO-002',
        customerName: 'Priya Singh',
        address: '45 Nehru Place, New Delhi 110019',
        destinationCountry: 'GB',
        weightKg: 0.5,
        qrCode: 'QR-002',
        contents: 'Clothing samples',
        valueInr: 50000,
      },
      {
        id: 'ORD-PICKUP-001',
        customerName: 'Amit Patel',
        address: '88 Rajouri Garden, New Delhi 110027',
        destinationCountry: 'IN',
        weightKg: 1.5,
        qrCode: 'QR-003',
        contents: 'Electronics accessories',
        valueInr: 79600,
      },
    ]);
    setLoading(false);
  }, []);

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const selectAll = () => {
    setSelected(new Set(orders.map((o) => o.id)));
  };

  const isInternational = (country: string) => country !== 'IN';

  const selectedOrders = orders.filter((o) => selected.has(o.id));
  const internationalOrders = selectedOrders.filter((o) =>
    isInternational(o.destinationCountry),
  );

  return (
    <div className="max-w-4xl mx-auto p-4 space-y-4">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Customs Documents</h1>
          <p className="text-sm text-gray-600">
            Auto-filled CN22/CN23 customs forms for international shipments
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
            onClick={() => {
              if (typeof window !== 'undefined') {
                window.print();
              }
            }}
            disabled={selected.size === 0}
            className="px-4 py-2 bg-blue-600 text-white rounded-md font-medium disabled:opacity-50 disabled:cursor-not-allowed hover:bg-blue-700 transition-colors"
          >
            Print customs forms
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
                    checked={
                      selected.size === orders.length && orders.length > 0
                    }
                    onChange={selectAll}
                    className="rounded"
                  />
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">
                  Order ID
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">
                  Customer
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">
                  Destination
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">
                  Contents
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase text-right">
                  Value
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">
                  Form
                </th>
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
                  <td className="px-4 py-3">
                    {o.destinationCountry}
                    {isInternational(o.destinationCountry) ? (
                      <span className="ml-1 text-[10px] bg-blue-100 text-blue-700 px-1.5 rounded">
                        International
                      </span>
                    ) : (
                      <span className="ml-1 text-[10px] bg-gray-100 text-gray-600 px-1.5 rounded">
                        Domestic
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">{o.contents}</td>
                  <td className="px-4 py-3 text-right font-mono">
                    {(o.valueInr / 100).toFixed(2)}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">
                    {isInternational(o.destinationCountry) ? 'CN22/CN23' : 'N/A'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selected.size > 0 && (
        <div className="mt-6">
          <h2 className="text-lg font-bold text-gray-900 mb-3">
            Customs form preview
          </h2>
          <p className="text-xs text-gray-500 mb-3">
            CN22/CN23 forms are required for international destinations (non-India).
            Domestic shipments show N/A.
          </p>
          <div className="grid gap-4 md:grid-cols-1">
            {internationalOrders.map((o) => (
              <div
                key={o.id}
                className="border-2 border-black p-4 bg-white"
                style={{
                  width: '210mm',
                  minHeight: '297mm',
                  breakInside: 'avoid',
                }}
              >
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <h2 className="text-xs font-bold text-black uppercase tracking-widest">
                      CN22 / CN23 Customs Declaration
                    </h2>
                    <p className="text-[10px] text-gray-600">
                      India Post — International parcel
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] font-mono font-bold">{o.id}</p>
                    <p className="text-[9px] text-gray-500">Order ID</p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3 mb-3">
                  <div>
                    <p className="text-[9px] font-bold text-gray-600 uppercase">
                      Sender
                    </p>
                    <p className="text-[10px] text-black">
                      Courier Booking Platform<br />
                      Delhi NCR, India
                    </p>
                  </div>
                  <div>
                    <p className="text-[9px] font-bold text-gray-600 uppercase">
                      Receiver
                    </p>
                    <p className="text-[10px] text-black">
                      {o.customerName}<br />
                      {o.address}<br />
                      {o.destinationCountry}
                    </p>
                  </div>
                </div>
                <div className="border border-black p-2 mb-3">
                  <p className="text-[9px] font-bold text-gray-600 uppercase mb-1">
                    Contents
                  </p>
                  <p className="text-[10px] text-black">{o.contents}</p>
                  <p className="text-[9px] font-bold text-gray-600 uppercase mt-1">
                    Weight
                  </p>
                  <p className="text-[10px] text-black">{o.weightKg} kg</p>
                  <p className="text-[9px] font-bold text-gray-600 uppercase mt-1">
                    Value (INR)
                  </p>
                  <p className="text-[10px] text-black font-mono">
                    {(o.valueInr / 100).toFixed(2)}
                  </p>
                </div>
                <div className="mt-3">
                  <div className="border border-black p-1 bg-white inline-block w-32 h-20 flex flex-col items-center justify-center">
                    <p className="text-[8px] font-mono font-bold">{o.qrCode}</p>
                    <p className="text-[7px] text-gray-500">QR for tracking</p>
                  </div>
                </div>
                <div className="mt-4 border-t border-black pt-2">
                  <p className="text-[9px] text-gray-500">
                    I certify that the particulars given in this customs declaration are correct.
                  </p>
                  <div className="mt-2 flex justify-between">
                    <div className="border-b border-black pb-1 w-40">
                      <p className="text-[8px] text-gray-500">Sender signature</p>
                    </div>
                    <div className="border-b border-black pb-1 w-40">
                      <p className="text-[8px] text-gray-500">Date</p>
                    </div>
                  </div>
                </div>
              </div>
            ))}
            {internationalOrders.length === 0 && selected.size > 0 && (
              <div className="p-3 bg-gray-50 border border-gray-200 rounded-md">
                <p className="text-xs text-gray-600">
                  Domestic shipments (India) do not require CN22/CN23 customs forms.
                </p>
              </div>
            )}
          </div>
          <button
            onClick={() => {
              if (typeof window !== 'undefined') {
                window.print();
              }
            }}
            className="mt-4 px-4 py-2 bg-blue-600 text-white rounded-md font-medium hover:bg-blue-700 transition-colors"
          >
            Print customs forms
          </button>
        </div>
      )}
    </div>
  );
}
