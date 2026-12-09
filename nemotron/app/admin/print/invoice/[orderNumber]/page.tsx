import { getOrder } from '@/lib/store'
import { formatMoney } from '@/lib/currency'

export default async function InvoicePage({ params }: { params: Promise<{ orderNumber: string }> }) {
  const { orderNumber } = await params
  const order = getOrder(orderNumber)
  if (!order) return <div>Order not found</div>

  const gst = '07AABCU1234R1ZP'

  return (
    <div className="print-page p-6" style={{ width: '210mm', minHeight: '297mm', margin: '0 auto', background: '#fff' }}>
      <div className="border border-black p-8" style={{ pageBreakInside: 'avoid' }}>
        <div className="flex justify-between items-start mb-6">
          <div>
            <div className="font-bold text-xl tracking-tight text-brand-600">Delhi Courier</div>
            <div className="text-sm text-gray-600">India Post Booking Office, Connaught Place, New Delhi 110001</div>
            <div className="text-sm text-gray-600">GSTIN: {gst}</div>
          </div>
          <div className="text-right">
            <div className="font-bold text-lg">TAX INVOICE</div>
            <div className="text-sm text-gray-600">Invoice No: {order.orderNumber}</div>
            <div className="text-sm text-gray-600">Date: {new Date(order.createdAt).toLocaleDateString()}</div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-6 mb-6">
          <div>
            <div className="font-semibold text-gray-900 mb-2">Bill to</div>
            <div className="text-sm">{order.receiverName}<br className="hidden md:block" />{order.receiverAddress}<br className="hidden md:block" />{order.receiverPhone}</div>
          </div>
          <div className="text-right">
            <div className="font-semibold text-gray-900 mb-2">Place of supply</div>
            <div className="text-sm">{order.destinationCountry}</div>
          </div>
        </div>

        <table className="w-full text-sm border-collapse mb-6">
          <thead>
            <tr>
              <th className="border p-2 text-left">Description</th>
              <th className="border p-2 text-left">Weight (kg)</th>
              <th className="border p-2 text-right">Rate (INR)</th>
              <th className="border p-2 text-right">Amount (INR)</th>
            </tr>
          </thead>
          <tbody>
            {order.items.map((it: any) => (
              <tr key={it.id}>
                <td className="border p-2">{it.description}</td>
                <td className="border p-2">{it.weightKg}</td>
                <td className="border p-2 text-right">{it.amount}</td>
                <td className="border p-2 text-right">{it.amount}</td>
              </tr>
            ))}
            <tr>
              <td className="border p-2 text-right" colSpan={3}>Subtotal</td>
              <td className="border p-2 text-right">{order.amount}</td>
            </tr>
          </tbody>
        </table>

        <div className="flex justify-end">
          <div className="text-right">
            <div className="text-sm"><strong>Grand total:</strong></div>
            <div className="text-lg font-bold">{formatMoney(order.amount)}</div>
          </div>
        </div>

        <div className="mt-8 border-t pt-4 text-xs text-gray-500">
          Delhi Courier • GSTIN {gst} • This is a computer-generated invoice.
        </div>
      </div>
    </div>
  )
}
