import { getOrder } from '@/lib/store'
import { qrSVG } from '@/lib/qrcode'

export default async function StickerPage({ params }: { params: Promise<{ orderNumber: string }> }) {
  const { orderNumber } = await params
  const order = getOrder(orderNumber)
  if (!order) return <div>Order not found</div>

  const qr = await qrSVG(order.orderNumber, 240)

  return (
    <div className="print-page p-2" style={{ width: '105mm', minHeight: '148mm', margin: '0 auto', background: '#fff' }}>
      <div className="border border-black p-4" style={{ pageBreakInside: 'avoid' }}>
        <div className="flex justify-between items-start mb-2">
          <div>
            <div className="text-xs font-bold tracking-wider uppercase text-gray-600">Delhi Courier</div>
            <div className="text-[10px] text-gray-500">Branded courier booking</div>
          </div>
          <div className="text-right">
            <div className="font-mono font-bold text-xl">{order.orderNumber}</div>
          </div>
        </div>

        <div className="border-t border-b border-black my-3 py-2">
          <div className="text-[10px] font-bold uppercase text-gray-600 mb-1">To (receiver)</div>
          <div className="text-[12px] font-semibold">{order.receiverName}</div>
          <div className="text-[11px]">{order.receiverAddress}</div>
          <div className="text-[11px]">{order.receiverPhone}</div>
        </div>

        <div className="grid grid-cols-3 gap-2 mb-2 text-[10px] text-gray-600">
          <div><div className="font-bold uppercase">Weight</div><div>{order.weightKg} kg</div></div>
          <div><div className="font-bold uppercase">Destination</div><div>{order.destinationCountry}</div></div>
          <div><div className="font-bold uppercase">Status</div><div>{order.status}</div></div>
        </div>

        <div className="flex items-start gap-4 mb-4">
          <div className="w-60 h-60 flex-shrink-0" dangerouslySetInnerHTML={{ __html: qr }} />
          <div className="flex-1">
            <div className="text-[10px] font-bold uppercase text-gray-600 mb-1">Scan QR</div>
            <div className="text-[9px] text-gray-700">Order: {order.orderNumber}</div>
            <div className="text-[9px] text-gray-700">Hand to India Post office</div>
          </div>
        </div>

        <div className="mt-2 text-[9px] text-gray-500">
          Delhi Courier • India Post Booking Office, Connaught Place, New Delhi 110001
        </div>
      </div>
    </div>
  )
}
