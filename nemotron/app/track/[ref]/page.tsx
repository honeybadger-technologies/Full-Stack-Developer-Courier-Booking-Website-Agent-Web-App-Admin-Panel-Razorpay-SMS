import { notFound } from 'next/navigation';
import { Card } from '@/components/ui/card';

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
  const tracking = DEMO_TRACKING[params.ref];

  if (!tracking) {
    notFound();
  }

  return (
    <div className="space-y-8">
      <div className="flex justify-between items-start">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Track Order</h1>
          <p className="text-sm text-gray-600">{tracking.orderId}</p>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatBox title="Status" value={tracking.status.replace('_', ' ')} />
        <StatBox title="Destination" value={tracking.destinationCountry} />
        <StatBox title="Amount" value={`₹${(tracking.totalPaise / 100).toFixed(2)}`} />
        <StatBox title="Tracking No." value={tracking.trackingNumber || '—'} />
      </div>

      {tracking.trackingNumber && (
        <Card className="p-4 bg-blue-50 border-blue-200">
          <p className="text-sm text-blue-800 flex items-center gap-2">
            <span>Track on India Post:</span>
            <a
              href={tracking.indiaPostTrackingLink}
              className="text-blue-600 hover:underline font-medium"
              target="_blank"
              rel="noopener noreferrer"
            >
              {tracking.trackingNumber}
            </a>
          </p>
        </Card>
      )}

      <div>
        <h2 className="text-lg font-bold text-gray-900 mb-3">Tracking timeline</h2>
        <div className="space-y-4">
          {tracking.timeline.map((event, i) => (
            <TimelineItem key={i} event={event} isLast={i === tracking.timeline.length - 1} />
          ))}
        </div>
      </div>
    </div>
  );
}

function StatBox({ title, value }: { title: string; value: string }) {
  return (
    <div className="p-4 rounded-lg border border-gray-200 bg-white">
      <p className="text-xs font-semibold text-gray-500 uppercase">{title}</p>
      <p className="text-sm font-semibold text-gray-900">{value}</p>
    </div>
  )
}

function TimelineItem({ event, isLast }: { event: { status: string; timestamp: string; note?: string }; isLast: boolean }) {
  return (
    <div className="relative pl-8 py-2 border-l-2 border-gray-200">
      <span className="absolute -left-[8px] top-2 w-2 h-2 rounded-full border-2 border-gray-300 bg-white" />
      <p className="text-sm font-medium text-gray-900">{event.status.replace('_', ' ')}</p>
      <p className="text-xs text-gray-500">
        {new Date(event.timestamp).toLocaleString()}
      </p>
      {event.note && (
        <p className="text-xs text-gray-400">{event.note}</p>
      )}
      {isLast && <div className="absolute -left-[8px] top-[2px] bottom-[2px] w-[1px] h-full bg-gray-200" />}
    </div>
  )
}
