export default function Page() {
  return (
    <div className="space-y-8">
      <div className="text-center">
        <h1 className="text-4xl font-bold text-gray-900 mb-4">Courier Booking Platform</h1>
        <p className="text-lg text-gray-600 max-w-2xl mx-auto">
          Book, track, and manage your parcels with India Post-powered shipping.
          Branded for your business — customers only see your brand.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <CardFeature
          icon="📦"
          title="Price Calculator"
          description="Calculate India Post rates by destination and weight, with admin margin and GST."
          href="/book"
        />
        <CardFeature
          icon="🚚"
          title="Book & Pay"
          description="Book single or bulk parcels and pay online with Razorpay (UPI, cards, net banking)."
          href="/book"
        />
        <CardFeature
          icon="📱"
          title="Track & Manage"
          description="Track parcels end-to-end with India Post tracking numbers and delivery status."
          href="/track/ORD-DEMO-001"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <CardFeature
          icon="🤝"
          title="Pickup Agent App"
          description="Scan QR stickers, update weight and photos, trigger balance payments."
          href="/agent/login"
        />
        <CardFeature
          icon="🏢"
          title="Admin Panel"
          description="Manage orders, customers, agents, payments, rates, and customs documents."
          href="/admin/login"
        />
        <CardFeature
          icon="📄"
          title="Documents"
          description="Print A6 stickers, CN22/CN23 customs forms, and GST invoices."
          href="/admin/login"
        />
      </div>
    </div>
  )
}

function CardFeature({
  icon,
  title,
  description,
  href,
}: {
  icon: string
  title: string
  description: string
  href: string
}) {
  return (
    <a
      href={href}
      className="group block p-6 rounded-xl border border-gray-200 bg-white hover:border-blue-300 hover:shadow-md transition-all"
    >
      <div className="text-2xl mb-3">{icon}</div>
      <h3 className="text-lg font-semibold text-gray-900 mb-2 group-hover:text-blue-600 transition-colors">
        {title}
      </h3>
      <p className="text-sm text-gray-600">{description}</p>
    </a>
  )
}
