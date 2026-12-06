'use client';

import { notFound } from 'next/navigation';
import { Button } from '@/components/ui/button';

interface InvoiceData {
  orderId: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  date: string;
  parcels: Array<{ qrCode: string; weightKg: number }>;
  destinationCountry: string;
  basePaise: number;
  marginPaise: number;
  subtotalPaise: number;
  gstPaise: number;
  totalPaise: number;
  status: string;
  trackingNumber?: string;
}

const DEMO_INVOICES: Record<string, InvoiceData> = {
  'ORD-DEMO-001': {
    orderId: 'ORD-DEMO-001',
    customerId: 'CUST-DEMO-001',
    customerName: 'Rahul Sharma',
    customerEmail: 'rahul@example.com',
    date: '25 Nov 2026',
    parcels: [{ qrCode: 'QR-001', weightKg: 1.0 }],
    destinationCountry: 'US',
    basePaise: 90000,
    marginPaise: 5000,
    subtotalPaise: 95000,
    gstPaise: 17100,
    totalPaise: 112100,
    status: 'delivered',
    trackingNumber: 'RA987654321IN',
  },
  'ORD-DEMO-002': {
    orderId: 'ORD-DEMO-002',
    customerId: 'CUST-DEMO-001',
    customerName: 'Rahul Sharma',
    customerEmail: 'rahul@example.com',
    date: '28 Nov 2026',
    parcels: [{ qrCode: 'QR-002', weightKg: 0.5 }],
    destinationCountry: 'GB',
    basePaise: 45000,
    marginPaise: 5000,
    subtotalPaise: 50000,
    gstPaise: 9000,
    totalPaise: 59000,
    status: 'shipped',
    trackingNumber: 'RA112233445IN',
  },
  'ORD-DEMO-003': {
    orderId: 'ORD-DEMO-003',
    customerId: 'CUST-DEMO-001',
    customerName: 'Rahul Sharma',
    customerEmail: 'rahul@example.com',
    date: '01 Dec 2026',
    parcels: [{ qrCode: 'QR-003', weightKg: 2.0 }],
    destinationCountry: 'IN',
    basePaise: 24000,
    marginPaise: 5000,
    subtotalPaise: 29000,
    gstPaise: 5220,
    totalPaise: 34220,
    status: 'picked_up',
  },
};

export default function InvoicePage({
  params,
}: { params: { orderId: string } }) {
  const invoice = DEMO_INVOICES[params.orderId];

  if (!invoice) {
    notFound();
  }

  return (
    <div className="max-w-xl mx-auto p-4 space-y-6">
      <div className="flex justify-between items-start">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Invoice</h1>
          <p className="text-sm text-gray-600">{invoice.orderId}</p>
        </div>
        <div className="text-right">
          <p className="text-sm font-medium text-gray-900">Courier Booking Platform</p>
          <p className="text-xs text-gray-500">Delhi NCR, India</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 mb-6">
        <div className="p-4 rounded-lg border border-gray-200 bg-gray-50">
          <p className="text-xs font-semibold text-gray-500 uppercase">Bill to</p>
          <p className="text-sm font-medium">{invoice.customerName}</p>
          <p className="text-sm text-gray-600">{invoice.customerEmail}</p>
          <p className="text-sm text-gray-600">{invoice.customerId}</p>
        </div>
        <div className="p-4 rounded-lg border border-gray-200 bg-gray-50">
          <p className="text-xs font-semibold text-gray-500 uppercase">Invoice date</p>
          <p className="text-sm font-medium">{invoice.date}</p>
          <p className="text-xs font-semibold text-gray-500 uppercase mt-2">Order status</p>
          <p className="text-sm capitalize">{invoice.status.replace('_', ' ')}</p>
        </div>
      </div>

      <table className="w-full text-sm border-collapse">
        <thead>
          <tr className="border-b border-gray-200">
            <th className="pb-2 text-left text-xs font-semibold text-gray-500">QR Code</th>
            <th className="pb-2 text-left text-xs font-semibold text-gray-500">Weight (kg)</th>
            <th className="pb-2 text-right text-xs font-semibold text-gray-500">Destination</th>
          </tr>
        </thead>
        <tbody>
          {invoice.parcels.map((p, i) => (
            <tr key={i} className="border-b border-gray-100">
              <td className="py-2 font-mono">{p.qrCode}</td>
              <td className="py-2">{p.weightKg}</td>
              <td className="py-2 text-right">{invoice.destinationCountry}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-6">
        <table className="w-full text-sm border-collapse">
          <tbody>
            <tr className="border-b border-gray-100">
              <td className="py-2 text-gray-600">India Post base</td>
              <td className="py-2 text-right font-mono">{ (invoice.basePaise / 100).toFixed(2) }</td>
            </tr>
            <tr className="border-b border-gray-100">
              <td className="py-2 text-gray-600">Admin margin</td>
              <td className="py-2 text-right font-mono">{ (invoice.marginPaise / 100).toFixed(2) }</td>
            </tr>
            <tr className="border-b border-gray-100">
              <td className="py-2 text-gray-600">Subtotal</td>
              <td className="py-2 text-right font-mono">{ (invoice.subtotalPaise / 100).toFixed(2) }</td>
            </tr>
            <tr className="border-b border-gray-100">
              <td className="py-2 text-gray-600">GST (18%)</td>
              <td className="py-2 text-right font-mono">{ (invoice.gstPaise / 100).toFixed(2) }</td>
            </tr>
            <tr className="border-t border-gray-200 font-bold">
              <td className="py-3 text-gray-900">Total</td>
              <td className="py-3 text-right text-lg font-mono text-blue-600">
                { (invoice.totalPaise / 100).toFixed(2) }
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {invoice.trackingNumber && (
        <div className="mt-6 p-4 rounded-lg border border-blue-200 bg-blue-50">
          <p className="text-sm text-blue-800">
            Tracking: <span className="font-mono">{invoice.trackingNumber}</span>
          </p>
        </div>
      )}

      <div className="mt-8">
        <Button
          onClick={() => window.print()}
          className="bg-blue-600 hover:bg-blue-700"
        >
          Print / Save as PDF
        </Button>
        <p className="text-xs text-gray-500 mt-2">
          Use your browser's print dialog to save this invoice as PDF.
        </p>
      </div>
    </div>
  );
}
