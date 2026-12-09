import { getOrder } from '@/lib/store'

export default async function CustomsPage({ params }: { params: Promise<{ orderNumber: string }> }) {
  const { orderNumber } = await params
  const order = getOrder(orderNumber)
  if (!order) return <div>Order not found</div>

  return (
    <div className="print-page p-4" style={{ width: '210mm', minHeight: '297mm', margin: '0 auto', background: '#fff' }}>
      <div className="border border-black p-6" style={{ pageBreakInside: 'avoid' }}>
        <div className="flex justify-between items-center mb-4">
          <div>
            <div className="font-bold text-lg tracking-tight">CN 22 / CN 23</div>
            <div className="text-sm text-gray-600">Customs declaration — international parcel</div>
          </div>
          <div className="text-right">
            <div className="font-mono font-bold">Order {order.orderNumber}</div>
          </div>
        </div>

        <table className="w-full text-sm border-collapse mb-4">
          <tr>
            <td className="border p-2 w-1/3"><strong>Sender</strong><br className="hidden md:block" />Delhi Courier<br className="hidden md:block" />India Post Booking Office, New Delhi</td>
            <td className="border p-2 w-1/3"><strong>Receiver</strong><br className="hidden md:block" />{order.receiverName}<br className="hidden md:block" />{order.receiverAddress}</td>
            <td className="border p-2"><strong>Destination country</strong><br className="hidden md:block" />{order.destinationCountry}</td>
          </tr>
        </table>

        <table className="w-full text-sm border-collapse mb-4">
          <thead>
            <tr>
              <th className="border p-2 text-left">Description of goods</th>
              <th className="border p-2 text-left">Qty</th>
              <th className="border p-2 text-left">Weight (kg)</th>
              <th className="border p-2 text-left">Value (INR)</th>
              <th className="border p-2 text-left">HS tariff</th>
              <th className="border p-2 text-left">Origin</th>
            </tr>
          </thead>
          <tbody>
            {order.items.map((it: any) => (
              <tr key={it.id}>
                <td className="border p-2">{it.description}</td>
                <td className="border p-2">1</td>
                <td className="border p-2">{it.weightKg}</td>
                <td className="border p-2">{it.amount}</td>
                <td className="border p-2">—</td>
                <td className="border p-2">India</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <p><strong>Total value:</strong> {order.amount} INR</p>
            <p><strong>Total weight:</strong> {order.weightKg} kg</p>
          </div>
          <div>
            <p><strong>Contents:</strong> Documents / merchandise</p>
            <p><strong>Invoice:</strong> attached</p>
          </div>
        </div>

        <div className="mt-6 border-t border-b pt-4 pb-2 text-sm">
          <p>I certify that the particulars given in this customs declaration are correct.</p>
          <p className="mt-2">Sender signature: ____________________&nbsp;&nbsp;&nbsp;Date: ____________</p>
        </div>
      </div>
    </div>
  )
}
