import { requireRole } from "@/lib/auth";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { Dl, Money, Notice, STATUS_LABELS, StatusBadge, formatDate, formatDateTime } from "@/components/ui";
import type { NotificationRow, OrderEvent, OrderStatus, Payment, Profile } from "@/lib/db/types";
import { formatWeight, trackingLink } from "@/lib/domain/format";
import { CONTENTS_TYPES } from "@/lib/domain/order-input";
import { PICKUP_SLOTS } from "@/lib/domain/pickup";
import { customsFormFor } from "@/lib/pdf/customs";
import { getSettings } from "@/lib/services/catalogue";
import { getOrder, orderBalance, photoUrl } from "@/lib/services/orders";
import { db } from "@/lib/supabase/admin";
import { assignAgent, recordPayment, resendNotification, settleOverpayment, updateStatus } from "../../actions";

export const metadata = { title: "Order" };

export default async function AdminOrderPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole(["admin"], "/admin/orders");
  const { id } = await params;
  const order = await getOrder(id);
  if (!order) notFound();

  const [balance, photo, settings, { data: customer }, { data: country }, { data: service }, { data: agents }, { data: events }, { data: allocations }, { data: notes }] =
    await Promise.all([
      orderBalance(id),
      photoUrl(order.photo_path),
      getSettings(),
      db().from("profiles").select("*").eq("id", order.customer_id).single<Profile>(),
      db().from("countries").select("name").eq("code", order.country_code).single(),
      db().from("services").select("name, carrier_service").eq("code", order.service_code).single(),
      db().from("profiles").select("id, full_name, role").in("role", ["agent", "admin"]).eq("is_active", true).order("full_name"),
      db().from("order_events").select("*").eq("order_id", id).order("created_at", { ascending: false }),
      db().from("payment_allocations").select("amount_paise, payments(*)").eq("order_id", id),
      db().from("notifications").select("*").eq("order_id", id).order("created_at", { ascending: false }).limit(30),
    ]);
  const payments = (allocations ?? []).map((a) => ({ ...(a.payments as unknown as Payment), allocated: a.amount_paise as number }));
  const suggestedForm = customsFormFor(order);

  return (
    <div className="space-y-6">
      <Link href="/admin/orders" className="link text-sm">← Orders</Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="font-mono">{order.code}</h1>
          <StatusBadge status={order.status} />
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`/api/admin/stickers?id=${order.id}`} target="_blank" className="btn-secondary">A6 sticker</a>
          <a href={`/api/admin/orders/${order.id}/customs?form=cn22`} target="_blank" className={suggestedForm === "cn22" ? "btn-primary" : "btn-secondary"}>CN22</a>
          <a href={`/api/admin/orders/${order.id}/customs?form=cn23`} target="_blank" className={suggestedForm === "cn23" ? "btn-primary" : "btn-secondary"}>CN23</a>
          {order.invoice_no && <a href={`/api/orders/${order.id}/invoice`} className="btn-secondary">GST invoice</a>}
          <Link href={`/track/${order.code}`} target="_blank" className="btn-secondary">Tracking page</Link>
        </div>
      </div>

      {balance > 0 && order.status !== "pending_payment" && <Notice tone="warning">Balance due from customer: <Money paise={balance} /></Notice>}
      {balance < 0 && <Notice tone="warning">Customer has overpaid by <Money paise={-balance} />. Settle it below.</Notice>}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="card space-y-3 lg:col-span-2">
          <h2>Shipment</h2>
          <div className="grid gap-6 sm:grid-cols-2">
            <div>
              <h3 className="mb-1 text-sm font-semibold text-slate-500">Sender (pickup)</h3>
              <p className="text-sm whitespace-pre-line">
                {[order.sender_name, order.sender_address1, order.sender_address2, `${order.sender_city}, ${order.sender_state} ${order.sender_pincode}`, order.sender_phone, order.sender_email].filter(Boolean).join("\n")}
              </p>
            </div>
            <div>
              <h3 className="mb-1 text-sm font-semibold text-slate-500">Receiver</h3>
              <p className="text-sm whitespace-pre-line">
                {[order.receiver_name, order.receiver_address1, order.receiver_address2, [order.receiver_city, order.receiver_state, order.receiver_postcode].filter(Boolean).join(", "), country?.name, order.receiver_phone, order.receiver_email].filter(Boolean).join("\n")}
              </p>
            </div>
          </div>
          <Dl rows={[
            ["Service", `${service?.name} (${service?.carrier_service})`],
            ["Weight", `${formatWeight(order.declared_weight_g)} declared${order.actual_weight_g ? ` · ${formatWeight(order.actual_weight_g)} actual` : ""}`],
            ["Dimensions", order.length_cm ? `${order.length_cm} × ${order.width_cm} × ${order.height_cm} cm` : "—"],
            ["Contents", `${CONTENTS_TYPES[order.contents_type as keyof typeof CONTENTS_TYPES] ?? order.contents_type}: ${order.items.map((i) => `${i.quantity} × ${i.description} (₹${(i.value_paise / 100).toFixed(2)}${i.hs_code ? `, HS ${i.hs_code}` : ""})`).join("; ")}`],
            ["Declared value", <Money key="v" paise={order.declared_value_paise} />],
            ["Pickup", `${formatDate(order.pickup_date)}, ${PICKUP_SLOTS[order.pickup_slot]}`],
            ["Customer", customer ? <Link key="c" href={`/admin/customers/${customer.id}`} className="link">{customer.full_name || customer.email}</Link> : "—"],
            ["Tracking", order.tracking_number ? <a key="t" href={trackingLink(settings.tracking_url_template, order.tracking_number)} target="_blank" rel="noopener noreferrer" className="link font-mono">{order.tracking_number}</a> : "—"],
            ["Invoice", order.invoice_no ?? "Not issued (unpaid)"],
          ]} />
          {photo && (
            // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL
            <img src={photo} alt="Parcel photo" className="max-h-64 rounded-lg border" />
          )}
        </div>

        <div className="card space-y-3">
          <h2>Charges</h2>
          <Dl rows={[
            ["Carrier rate", <Money key="b" paise={order.base_rate_paise} />],
            ["Margin", <Money key="m" paise={order.margin_paise} />],
            ["GST", <Money key="g" paise={order.gst_paise} />],
            ["Total", <Money key="t" paise={order.total_paise} className="font-semibold" />],
            ["Balance", <Money key="bal" paise={balance} className={balance === 0 ? "" : "font-semibold text-amber-700"} />],
          ]} />
          <h3 className="pt-2 text-sm font-semibold">Payments</h3>
          <ul className="space-y-2 text-sm">
            {payments.map((p) => (
              <li key={p.id} className="rounded border border-slate-100 p-2">
                <div className="flex justify-between gap-2">
                  <span>{p.kind} · {p.method.replace("_", " ")}</span>
                  <Money paise={p.allocated} />
                </div>
                <div className="text-xs text-slate-500">
                  {p.status}{p.paid_at ? ` ${formatDateTime(p.paid_at)}` : ""}
                  {p.razorpay_payment_id && ` · ${p.razorpay_payment_id}`}
                  {p.razorpay_refund_id && ` · ${p.razorpay_refund_id}`}
                  {p.reference && ` · ref ${p.reference}`}
                  {p.payment_link_url && p.status === "created" && <> · <a href={p.payment_link_url} className="link" target="_blank" rel="noopener noreferrer">payment link</a></>}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="card space-y-3">
          <h2>Status &amp; tracking</h2>
          <ActionForm action={updateStatus} submit="Update">
            <input type="hidden" name="orderId" value={order.id} />
            <div>
              <label htmlFor="status" className="label">Status</label>
              <select id="status" name="status" defaultValue={order.status === "at_office" ? "shipped" : order.status} className="input">
                {(Object.keys(STATUS_LABELS) as OrderStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="tracking_number" className="label">India Post tracking number</label>
              <input id="tracking_number" name="tracking_number" defaultValue={order.tracking_number ?? ""} className="input font-mono uppercase" placeholder="EE123456789IN" />
            </div>
            <div>
              <label htmlFor="note" className="label">Note (optional)</label>
              <input id="note" name="note" className="input" />
            </div>
          </ActionForm>
          <p className="text-xs text-slate-500">Booked, picked up, shipped and delivered send SMS and email to the customer.</p>
        </div>

        <div className="card space-y-3">
          <h2>Agent</h2>
          <ActionForm action={assignAgent} submit="Assign">
            <input type="hidden" name="orderId" value={order.id} />
            <select name="agentId" defaultValue={order.agent_id ?? ""} className="input" aria-label="Agent">
              <option value="">Unassigned</option>
              {(agents ?? []).map((a) => <option key={a.id} value={a.id}>{a.full_name || a.id.slice(0, 8)} ({a.role})</option>)}
            </select>
          </ActionForm>
          <h2 className="pt-3">Record payment</h2>
          <ActionForm action={recordPayment} submit="Record">
            <input type="hidden" name="orderId" value={order.id} />
            <div className="grid grid-cols-2 gap-2">
              <select name="method" className="input" aria-label="Method">
                <option value="bank_transfer">Bank transfer</option>
                <option value="cash">Cash</option>
              </select>
              <input name="amount" className="input" inputMode="decimal" placeholder="Amount ₹" defaultValue={balance > 0 ? (balance / 100).toFixed(2) : ""} aria-label="Amount in rupees" />
            </div>
            <input name="reference" className="input" placeholder="UTR / receipt no." aria-label="Reference" />
          </ActionForm>
        </div>

        <div className="card space-y-3">
          {balance < 0 && (
            <>
              <h2>Overpayment</h2>
              <ActionForm action={settleOverpayment} submit="Refund to payment method" buttonClass="btn-secondary" confirm="Issue a Razorpay refund?">
                <input type="hidden" name="orderId" value={order.id} />
                <input type="hidden" name="how" value="refund" />
              </ActionForm>
              <ActionForm action={settleOverpayment} submit="Add as account credit" buttonClass="btn-secondary">
                <input type="hidden" name="orderId" value={order.id} />
                <input type="hidden" name="how" value="credit" />
              </ActionForm>
            </>
          )}
          <h2>Resend notification</h2>
          <ActionForm action={resendNotification} submit="Send" buttonClass="btn-secondary">
            <input type="hidden" name="orderId" value={order.id} />
            <select name="event" className="input" aria-label="Message">
              <option value="booked">Booked</option>
              <option value="picked_up">Picked up</option>
              <option value="shipped">Shipped</option>
              <option value="delivered">Delivered</option>
            </select>
          </ActionForm>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card">
          <h2 className="mb-3">Timeline</h2>
          <ul className="space-y-2 text-sm">
            {((events ?? []) as OrderEvent[]).map((e) => (
              <li key={e.id} className="flex flex-wrap justify-between gap-2 border-b border-slate-100 pb-2 last:border-0">
                <span>{e.status && <strong>{STATUS_LABELS[e.status]} </strong>}{e.note}</span>
                <span className="text-slate-500">{formatDateTime(e.created_at)}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="card">
          <h2 className="mb-3">Notifications</h2>
          <ul className="space-y-2 text-sm">
            {((notes ?? []) as NotificationRow[]).map((n) => (
              <li key={n.id} className="border-b border-slate-100 pb-2 last:border-0">
                <span className={n.status === "sent" ? "text-emerald-700" : n.status === "failed" ? "text-red-700" : "text-slate-500"}>{n.status}</span> · {n.channel} · {n.event} · {n.recipient}
                <span className="block text-xs text-slate-500">{formatDateTime(n.created_at)}{n.error && ` · ${n.error}`}</span>
              </li>
            ))}
            {(notes ?? []).length === 0 && <li className="text-slate-500">None yet.</li>}
          </ul>
        </div>
      </div>
    </div>
  );
}
