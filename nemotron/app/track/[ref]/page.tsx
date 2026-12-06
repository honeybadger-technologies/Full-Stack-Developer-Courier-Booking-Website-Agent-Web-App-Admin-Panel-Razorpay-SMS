import { notFound } from 'next/navigation';

interface TrackingData {
  orderId: string;
  status: string;
  trackingNumber?: string;
  indiaPostTrackingLink?: string;
  destinationCountry: string;
  totalPaise: number;
  createdAt: string;
  updatedAt: string;
  timeline: Array<{ status: string; timestamp: string; note?: string }>;
}

const DEMO_TRACKING: Record<string, TrackingData> = {
  'ORD-DEMO-001': {
    orderId: 'ORD-DEMO-001',
    status: 'delivered',
    trackingNumber: 'RA987654321IN',
    indiaPostTrackingLink: 'https://track.indiapost.gov.in/?consignmentNo=RA987654321IN',
    destinationCountry: 'US',
    totalPaise: 165200,
    createdAt: '2026-11-25T10:00:00Z',
    updatedAt: '2026-11-28T16:45:00Z',
    timeline: [
      { status: 'quoted', timestamp: '2026-11-25T10:00:00Z', note: 'Order created' },
      { status: 'booked', timestamp: '2026-11-25T10:30:00Z', note: 'Booking confirmed' },
      { status: 'picked_up', timestamp: '2026-11-26T09:00:00Z', note: 'Picked up by agent' },
      { status: 'shipped', timestamp: '2026-11-27T08:00:00Z', note: 'Shipped to destination' },
      { status: 'delivered', timestamp: '2026-11-28T16:45:00Z', note: 'Delivered to customer' },
    ],
  },
  'ORD-DEMO-002': {
    orderId: 'ORD-DEMO-002',
    status: 'shipped',
    trackingNumber: 'RA112233445IN',
    indiaPostTrackingLink: 'https://track.indiapost.gov.in/?consignmentNo=RA112233445IN',
    destinationCountry: 'GB',
    totalPaise: 59000,
    createdAt: '2026-11-28T14:30:00Z',
    updatedAt: '2026-11-30T11:20:00Z',
    timeline: [
      { status: 'quoted', timestamp: '2026-11-28T14:30:00Z', note: 'Order created' },
      { status: 'booked', timestamp: '2026-11-28T15:00:00Z', note: 'Booking confirmed' },
      { status: 'picked_up', timestamp: '2026-11-29T10:00:00Z', note: 'Picked up by agent' },
      { status: 'shipped', timestamp: '2026-11-30T11:20:00Z', note: 'Shipped to destination' },
    ],
  },
  'ORD-DEMO-003': {
    orderId: 'ORD-DEMO-003',
    status: 'picked_up',
    destinationCountry: 'IN',
    totalPaise: 14160,
    createdAt: '2026-12-01T09:15:00Z',
    updatedAt: '2026-12-01T14:00:00Z',
    timeline: [
      { status: 'quoted', timestamp: '2026-12-01T09:15:00Z', note: 'Order created' },
      { status: 'booked', timestamp: '2026-12-01T09:45:00Z', note: 'Booking confirmed' },
      { status: 'picked_up', timestamp: '2026-12-01T14:00:00Z', note: 'Picked up by agent' },
    ],
  },
};

export default function TrackingPage({
  params,
}: { params: { ref: string } }) {
  const { ref } = params;
  const tracking = DEMO_TRACKING[ref as string];

  if (!tracking) {
    notFound();
  }

  return (
    <div className="max-w-2xl mx-auto p-4 space-y-4">
      <div className="flex justify-between items-start">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Track Order</h1>
          <p className="text-sm text-gray-600">{tracking.orderId}</p>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="p-3 bg-gray-50 border border-gray-200 rounded-md">
          <p className="text-xs text-gray-500 uppercase font-semibold">Status</p>
          <p className="text-sm font-semibold text-gray-900 capitalize">
            {tracking.status.replace('_', ' ')}
          </p>
        </div>
        <div className="p-3 bg-gray-50 border border-gray-200 rounded-md">
          <p className="text-xs text-gray-500 uppercase font-semibold">Destination</p>
          <p className="text-sm font-semibold">{tracking.destinationCountry}</p>
        </div>
        <div className="p-3 bg-gray-50 border border-gray-200 rounded-md">
          <p className="text-xs text-gray-500 uppercase font-semibold">Amount</p>
          <p className="text-sm font-mono font-semibold">
            {(tracking.totalPaise / 100).toFixed(2)}
          </p>
        </div>
        <div className="p-3 bg-gray-50 border border-gray-200 rounded-md">
          <p className="text-xs text-gray-500 uppercase font-semibold">Tracking No.</p>
          <p className="text-sm font-mono">
            {tracking.trackingNumber || '—'}
          </p>
        </div>
      </div>

      {tracking.trackingNumber && (
        <div className="p-3 bg-blue-50 border border-blue-200 rounded-md">
          <p className="text-sm text-blue-800">
            Track on India Post:{' '}
            <a
              href={tracking.indiaPostTrackingLink}
              className="text-blue-600 hover:underline font-medium"
              target="_blank"
              rel="noopener noreferrer"
            >
              {tracking.trackingNumber}
            </a>
          </p>
        </div>
      )}

      <div>
        <h2 className="text-lg font-bold text-gray-900 mb-3">Tracking timeline</h2>
        <div className="space-y-3">
          {tracking.timeline.map((event, i) => (
            <div key={i} className="relative pl-8 py-2 border-l-2">
              <span className="absolute -left-px top-2 w-2 h-2 rounded-full border-2 border-gray-300 bg-white" />
              <p className="text-sm font-medium text-gray-900">
                {event.status.replace('_', ' ')}
              </p>
              <p className="text-xs text-gray-500">
                {new Date(event.timestamp).toLocaleString()}
              </p>
              {event.note && (
                <p className="text-xs text-gray-400">{event.note}</p>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
