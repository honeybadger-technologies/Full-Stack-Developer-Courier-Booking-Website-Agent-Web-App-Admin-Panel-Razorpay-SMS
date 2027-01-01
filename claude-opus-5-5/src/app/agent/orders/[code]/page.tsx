import Link from "next/link";
import { Dl, Money, Notice, StatusBadge, formatDate } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { formatWeight, mapsLink } from "@/lib/domain/format";
import { CONTENTS_TYPES } from "@/lib/domain/order-input";
import { PICKUP_SLOTS } from "@/lib/domain/pickup";
import { getOrderByCode, orderBalance, photoUrl } from "@/lib/services/orders";
import { db } from "@/lib/supabase/admin";
import { OrderActionButton } from "./order-actions";
import { WeighForm } from "./weigh-form";

export const metadata = { title: "Pickup" };

export default async function AgentOrderPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const agent = await requireRole(["agent", "admin"], "/agent");
  const order = await getOrderByCode(code);
  if (!order) {
    return (
      <div className="card space-y-3">
        <h1>Sticker not recognised</h1>
        <p className="text-sm">No order with code <span className="font-mono">{code}</span>.</p>
        <Link href="/agent/scan" className="btn-primary">Scan again</Link>
      </div>
    );
  }
  const [balance, photo, { data: country }, { data: assignee }] = await Promise.all([
    orderBalance(order.id),
    photoUrl(order.photo_path),
    db().from("countries").select("name").eq("code", order.country_code).single(),
    order.agent_id ? db().from("profiles").select("full_name").eq("id", order.agent_id).single() : Promise.resolve({ data: null }),
  ]);
  const address = [order.sender_address1, order.sender_address2, order.sender_city, order.sender_state, order.sender_pincode];
  const canWeigh = order.status === "booked" || order.status === "picked_up";

  return (
    <div className="space-y-4">
      <div className="card space-y-3">
        <div className="flex items-center justify-between">
          <h1 className="font-mono">{order.code}</h1>
          <StatusBadge status={order.status} />
        </div>
        <Dl rows={[
          ["Customer", order.sender_name],
          ["Phone", <a key="p" href={`tel:${order.sender_phone}`} className="link">{order.sender_phone}</a>],
          ["Address", address.filter(Boolean).join(", ")],
          ["Pickup", `${formatDate(order.pickup_date)}, ${PICKUP_SLOTS[order.pickup_slot]}`],
          ["To", `${order.receiver_name}, ${country?.name ?? order.country_code}`],
          ["Declared", formatWeight(order.declared_weight_g)],
          ["Contents", `${CONTENTS_TYPES[order.contents_type as keyof typeof CONTENTS_TYPES] ?? ""}: ${order.items.map((i) => `${i.quantity} × ${i.description}`).join(", ")}`],
          ["Agent", assignee?.full_name ?? "Unassigned"],
        ]} />
        <a href={mapsLink(address)} target="_blank" rel="noopener noreferrer" className="btn-secondary w-full">Open in Maps</a>
      </div>

      {order.status === "pending_payment" && <Notice tone="warning">Not paid yet. Do not collect this parcel.</Notice>}
      {balance > 0 && order.status !== "pending_payment" && (
        <Notice tone="warning">Balance due: <Money paise={balance} />. The customer has been sent a payment link.</Notice>
      )}

      {!order.agent_id && canWeigh && <OrderActionButton action="claim" orderId={order.id} label="Assign to me" className="btn-secondary" />}

      {canWeigh && (
        <WeighForm orderId={order.id} declaredG={order.declared_weight_g} currentG={order.actual_weight_g} hasPhoto={!!order.photo_path} />
      )}
      {photo && (
        <div className="card">
          {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL */}
          <img src={photo} alt={`Parcel ${order.code}`} className="max-h-64 rounded-lg" />
        </div>
      )}

      {order.status === "booked" && (
        <OrderActionButton action="pickup" orderId={order.id} label={order.actual_weight_g && order.photo_path ? "Mark picked up" : "Mark picked up (weigh first)"} />
      )}
      {order.status === "picked_up" && (order.agent_id === agent.id || agent.role === "admin") && (
        <OrderActionButton action="handover" orderId={order.id} label="Handed to office" />
      )}
    </div>
  );
}
