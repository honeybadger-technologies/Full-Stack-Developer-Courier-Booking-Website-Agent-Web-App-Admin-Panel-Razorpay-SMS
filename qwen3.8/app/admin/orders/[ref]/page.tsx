import { adminOrder } from "@/lib/app/data";
import { requireRole } from "@/lib/auth/session";
import { StatusBadge } from "@/lib/ui/kit";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

// Order detail for the admin: the parcel summary + links to print the sticker, customs form, and
// GST invoice, plus the tracking entry (handled on the board). The brand is the only name shown.
export default async function OrderDetailPage({ params }: { params: { ref: string } }) {
  await requireRole("admin");
  const order = await adminOrder(params.ref);
  if (!order) notFound();

  return (
    <div className="grid">
      <div className="row spread">
        <h1>Order {order.ref}</h1>
        <StatusBadge status={order.status} />
      </div>
      <p className="muted">
        Pickup: {order.pickup?.agentName ?? "unassigned"} · {order.pickup?.address}
      </p>

      {order.parcels.map((p) => (
        <div className="card" key={p.id}>
          <strong>{p.ref}</strong>
          <p className="muted">
            {p.destinationCountry} · {p.declaredWeightKg} kg
            {p.actualWeightKg ? ` (actual ${p.actualWeightKg} kg)` : ""} · {p.contents}
          </p>
          {p.indiaPostTrackingNumber && <p>Tracking: {p.indiaPostTrackingNumber}</p>}
          <div className="row">
            <a className="btn secondary" href={`/admin/orders/${order.ref}/sticker?parcel=${p.id}`}>
              Sticker
            </a>
            <a className="btn secondary" href={`/admin/orders/${order.ref}/customs?parcel=${p.id}`}>
              Customs
            </a>
            <a className="btn secondary" href={`/admin/orders/${order.ref}/invoice`}>
              Invoice
            </a>
          </div>
        </div>
      ))}

      <p>
        <a href="/admin">← Back to orders</a>
      </p>
    </div>
  );
}
