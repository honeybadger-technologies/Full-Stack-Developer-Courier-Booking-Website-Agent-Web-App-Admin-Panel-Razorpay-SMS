import Link from "next/link";
import { StatusBadge, formatDate } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import type { Order } from "@/lib/db/types";
import { mapsLink } from "@/lib/domain/format";
import { PICKUP_SLOTS, todayIST } from "@/lib/domain/pickup";
import { db } from "@/lib/supabase/admin";

export const metadata = { title: "Today's pickups" };

const SLOT_ORDER = { morning: 0, afternoon: 1, evening: 2 };

function PickupCard({ o, mine }: { o: Order; mine: boolean }) {
  const address = [o.sender_address1, o.sender_address2, o.sender_city, o.sender_pincode];
  return (
    <li className="card space-y-2 p-4">
      <div className="flex items-center justify-between gap-2">
        <Link href={`/agent/orders/${o.code}`} className="font-mono text-lg font-bold text-brand-700">{o.code}</Link>
        <StatusBadge status={o.status} />
      </div>
      <p className="font-semibold">{o.sender_name}</p>
      <p className="text-sm text-slate-700">{address.filter(Boolean).join(", ")}</p>
      <p className="text-sm text-slate-500">
        {formatDate(o.pickup_date)} · {PICKUP_SLOTS[o.pickup_slot]}
        {!mine && " · unassigned"}
      </p>
      <div className="grid grid-cols-3 gap-2 pt-1">
        <a href={`tel:${o.sender_phone}`} className="btn-secondary px-2">Call</a>
        <a href={mapsLink(address)} target="_blank" rel="noopener noreferrer" className="btn-secondary px-2">Map</a>
        <Link href={`/agent/orders/${o.code}`} className="btn-primary px-2">Open</Link>
      </div>
    </li>
  );
}

export default async function AgentHome() {
  const agent = await requireRole(["agent", "admin"], "/agent");
  const today = todayIST();
  const { data } = await db()
    .from("orders")
    .select("*")
    .or(`agent_id.eq.${agent.id},agent_id.is.null`)
    .in("status", ["booked", "picked_up"])
    .lte("pickup_date", today)
    .order("pickup_date")
    .limit(200);
  const orders = ((data ?? []) as Order[]).sort(
    (a, b) => a.pickup_date.localeCompare(b.pickup_date) || SLOT_ORDER[a.pickup_slot] - SLOT_ORDER[b.pickup_slot],
  );
  const toPick = orders.filter((o) => o.status === "booked");
  const toDrop = orders.filter((o) => o.status === "picked_up" && o.agent_id === agent.id);

  return (
    <div className="space-y-6">
      <h1>Pickups for {formatDate(today)}</h1>
      <section className="space-y-3">
        <h2>To pick up ({toPick.length})</h2>
        {toPick.length === 0 && <p className="text-sm text-slate-600">Nothing left to pick up today.</p>}
        <ul className="space-y-3">{toPick.map((o) => <PickupCard key={o.id} o={o} mine={o.agent_id === agent.id} />)}</ul>
      </section>
      {toDrop.length > 0 && (
        <section className="space-y-3">
          <h2>Take to the office ({toDrop.length})</h2>
          <ul className="space-y-3">{toDrop.map((o) => <PickupCard key={o.id} o={o} mine />)}</ul>
        </section>
      )}
    </div>
  );
}
