import Link from "next/link";
import { notFound } from "next/navigation";
import { Dl, Money, Notice, STATUS_LABELS, StatusBadge, formatDate, formatDateTime } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import type { Order, OrderEvent, Payment } from "@/lib/db/types";
import { formatWeight, trackingLink } from "@/lib/domain/format";
import { CONTENTS_TYPES } from "@/lib/domain/order-input";
import { PICKUP_SLOTS } from "@/lib/domain/pickup";
import { getSettings } from "@/lib/services/catalogue";
import { createSupabaseServer } from "@/lib/supabase/server";

export const metadata = { title: "Booking" };

export default async function CustomerOrderPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ paid?: string; booked?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  await requireRole(["customer"], `/account/orders/${id}`);
  const supabase = await createSupabaseServer();
  const { data: order } = await supabase.from("orders").select("*").eq("id", id).maybeSingle<Order>();
  if (!order) notFound();

  const [{ data: events }, { data: allocations }, { data: balanceRow }, settings] = await Promise.all([
    supabase.from("order_events").select("*").eq("order_id", id).order("created_at", { ascending: false }),
    supabase.from("payment_allocations").select("amount_paise, payments(*)").eq("order_id", id),
    supabase.from("order_balances").select("balance_paise").eq("order_id", id).maybeSingle(),
    getSettings(),
  ]);
  const payments = (allocations ?? []).map((a) => ({ ...(a.payments as unknown as Payment), allocated: a.amount_paise }));
  const open = payments.find((p) => p.status === "created" && p.method === "razorpay");
  const balance = (balanceRow?.balance_paise as number | undefined) ?? 0;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/account" className="link text-sm">← All bookings</Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-mono">{order.code}</h1>
        <StatusBadge status={order.status} />
      </div>
      {(sp.paid || sp.booked) && <Notice tone="success">Your booking is confirmed. We will pick it up on {formatDate(order.pickup_date)}.</Notice>}
      {open && (
        <Notice tone="warning">
          <Money paise={open.amount_paise} /> is due.{" "}
          <Link href={`/checkout/${open.id}`} className="link">Pay now</Link>
        </Notice>
      )}

      <div className="flex flex-wrap gap-2">
        <Link href={`/track/${order.code}`} className="btn-secondary">Tracking page</Link>
        {order.invoice_no && <a href={`/api/orders/${order.id}/invoice`} className="btn-secondary">Download invoice</a>}
        {order.tracking_number && (
          <a href={trackingLink(settings.tracking_url_template, order.tracking_number)} target="_blank" rel="noopener noreferrer" className="btn-secondary">
            Track {order.tracking_number}
          </a>
        )}
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <div className="card space-y-3">
          <h2>Parcel</h2>
          <Dl rows={[
            ["Destination", order.country_code],
            ["Receiver", `${order.receiver_name}, ${order.receiver_city}`],
            ["Declared weight", formatWeight(order.declared_weight_g)],
            ["Weighed at pickup", order.actual_weight_g ? formatWeight(order.actual_weight_g) : "Not yet"],
            ["Contents", `${CONTENTS_TYPES[order.contents_type as keyof typeof CONTENTS_TYPES] ?? order.contents_type}: ${order.items.map((i) => `${i.quantity} × ${i.description}`).join(", ")}`],
            ["Pickup", `${formatDate(order.pickup_date)}, ${PICKUP_SLOTS[order.pickup_slot]}`],
          ]} />
        </div>
        <div className="card space-y-3">
          <h2>Charges</h2>
          <Dl rows={[
            ["Shipping", <Money key="s" paise={order.base_rate_paise + order.margin_paise} />],
            ["GST", <Money key="g" paise={order.gst_paise} />],
            ["Total", <Money key="t" paise={order.total_paise} className="font-semibold" />],
            ["Balance", balance === 0 ? "Settled" : balance > 0 ? <Money key="b" paise={balance} className="text-amber-700" /> : <span key="b">Overpaid <Money paise={-balance} /></span>],
          ]} />
          <ul className="space-y-1 text-sm text-slate-600">
            {payments.filter((p) => p.status === "paid").map((p) => (
              <li key={p.id}>
                {formatDate(p.paid_at)} · {p.kind === "refund" ? (p.method === "credit" ? "Credited to account" : "Refunded") : `Paid by ${p.method.replace("_", " ")}`} · <Money paise={p.allocated} />
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="card">
        <h2 className="mb-3">Timeline</h2>
        <ul className="space-y-2 text-sm">
          {((events ?? []) as OrderEvent[]).map((e) => (
            <li key={e.id} className="flex flex-wrap justify-between gap-2 border-b border-slate-100 pb-2 last:border-0">
              <span>{e.status ? <strong>{STATUS_LABELS[e.status]}</strong> : null} {e.note && <span className="text-slate-600">{e.status ? " · " : ""}{e.note}</span>}</span>
              <span className="text-slate-500">{formatDateTime(e.created_at)}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
