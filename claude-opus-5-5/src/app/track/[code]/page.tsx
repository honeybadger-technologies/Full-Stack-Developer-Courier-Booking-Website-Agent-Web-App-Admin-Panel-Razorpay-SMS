import Link from "next/link";
import { STATUS_LABELS, formatDateTime } from "@/components/ui";
import type { OrderEvent, OrderStatus } from "@/lib/db/types";
import { formatWeight, trackingLink } from "@/lib/domain/format";
import { publicEnv } from "@/lib/env";
import { getSettings } from "@/lib/services/catalogue";
import { getOrderByCode, orderBalance } from "@/lib/services/orders";
import { db } from "@/lib/supabase/admin";

export const metadata = { title: "Tracking" };

const STEPS: OrderStatus[] = ["booked", "picked_up", "at_office", "shipped", "delivered"];

// Public by design: anyone with the unguessable order code sees status only, never names or addresses.
export default async function TrackingPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const order = await getOrderByCode(code);
  if (!order) {
    return (
      <div className="mx-auto max-w-md card space-y-3">
        <h1>Parcel not found</h1>
        <p className="text-sm text-slate-600">Check the order number on your confirmation SMS or email.</p>
        <Link href="/track" className="link">Try again</Link>
      </div>
    );
  }
  const [{ data: events }, { data: country }, { data: service }, settings, balance] = await Promise.all([
    db().from("order_events").select("*").eq("order_id", order.id).not("status", "is", null).order("created_at"),
    db().from("countries").select("name").eq("code", order.country_code).single(),
    db().from("services").select("name").eq("code", order.service_code).single(),
    getSettings(),
    orderBalance(order.id),
  ]);
  const reached = STEPS.indexOf(order.status);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="card space-y-2">
        <p className="text-sm text-slate-500">{publicEnv.brandName()} shipment</p>
        <h1 className="font-mono">{order.code}</h1>
        <p className="text-slate-700">
          {service?.name} to <strong>{country?.name ?? order.country_code}</strong> · {formatWeight(order.actual_weight_g ?? order.declared_weight_g)}
        </p>
        <p className="text-xl font-semibold text-brand-700">{STATUS_LABELS[order.status]}</p>
        {order.status === "pending_payment" && <p className="text-sm text-amber-700">This booking is waiting for payment.</p>}
        {balance > 0 && order.status !== "pending_payment" && (
          <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
            A balance payment is due for this parcel. Use the link in your SMS, or <Link href="/account" className="link">sign in</Link> to pay.
          </p>
        )}
      </div>

      {order.status !== "cancelled" && (
        <ol className="card grid grid-cols-5 gap-1 text-center text-xs sm:text-sm">
          {STEPS.map((s, i) => (
            <li key={s} className="space-y-2">
              <div className={`mx-auto h-3 w-3 rounded-full ${i <= reached ? "bg-brand-600" : "bg-slate-300"}`} />
              <p className={i <= reached ? "font-semibold" : "text-slate-500"}>{STATUS_LABELS[s]}</p>
            </li>
          ))}
        </ol>
      )}

      {order.tracking_number && (
        <div className="card space-y-2">
          <h2>International tracking</h2>
          <p className="text-sm">
            Tracking number: <span className="font-mono font-semibold">{order.tracking_number}</span>
          </p>
          <a href={trackingLink(settings.tracking_url_template, order.tracking_number)} target="_blank" rel="noopener noreferrer" className="btn-secondary">
            Track with the postal network
          </a>
        </div>
      )}

      <div className="card">
        <h2 className="mb-3">History</h2>
        <ul className="space-y-3">
          {((events ?? []) as OrderEvent[]).slice().reverse().map((e) => (
            <li key={e.id} className="flex justify-between gap-4 border-b border-slate-100 pb-2 text-sm last:border-0">
              <span className="font-medium">{e.status ? STATUS_LABELS[e.status] : ""}</span>
              <span className="text-slate-500">{formatDateTime(e.created_at)}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
