import { requireRole } from "@/lib/auth";
import Link from "next/link";
import { Money, PageHeader, STATUS_LABELS, StatusBadge, formatDate } from "@/components/ui";
import type { Order, OrderStatus } from "@/lib/db/types";
import { db } from "@/lib/supabase/admin";

export const metadata = { title: "Orders" };

const PAGE = 50;

type Search = { q?: string; status?: string; pickup?: string; balance?: string; page?: string };

export default async function AdminOrders({ searchParams }: { searchParams: Promise<Search> }) {
  await requireRole(["admin"], "/admin/orders");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  let query = db()
    .from("orders_with_balance")
    .select("id, code, status, sender_name, sender_phone, receiver_name, country_code, pickup_date, pickup_slot, total_paise, tracking_number, agent_id, created_at", { count: "exact" })
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE, page * PAGE - 1);

  if (sp.status && sp.status in STATUS_LABELS) query = query.eq("status", sp.status);
  if (sp.pickup && /^\d{4}-\d{2}-\d{2}$/.test(sp.pickup)) query = query.eq("pickup_date", sp.pickup);
  const q = (sp.q ?? "").trim().slice(0, 60);
  if (q) {
    const code = q.toUpperCase().replace(/[^0-9A-Z]/g, "");
    const digits = q.replace(/\D/g, "");
    const text = q.replace(/[^\p{L}\p{N} .'-]/gu, "");
    const ors = [`code.eq.${code}`, `tracking_number.eq.${code}`];
    if (text) ors.push(`sender_name.ilike.*${text}*`, `receiver_name.ilike.*${text}*`);
    if (digits.length >= 4) ors.push(`sender_phone.ilike.*${digits}*`);
    query = query.or(ors.join(","));
  }
  if (sp.balance === "due") query = query.gt("balance_paise", 0).neq("status", "pending_payment");
  if (sp.balance === "over") query = query.lt("balance_paise", 0);

  const { data, count } = await query;
  const orders = (data ?? []) as Order[];
  const pages = Math.ceil((count ?? 0) / PAGE);
  const qs = (p: number) => `?${new URLSearchParams({ ...Object.fromEntries(Object.entries(sp).filter(([, v]) => v)), page: String(p) })}`;

  return (
    <div>
      <PageHeader title={`Orders (${count ?? 0})`}>
        <button form="stickers" className="btn-primary">Print selected stickers</button>
      </PageHeader>

      <form className="card mb-4 grid gap-3 sm:grid-cols-[1fr_12rem_11rem_auto] sm:items-end">
        <div>
          <label htmlFor="q" className="label">Search</label>
          <input id="q" name="q" defaultValue={sp.q} className="input" placeholder="Order no., tracking no., name or phone" />
        </div>
        <div>
          <label htmlFor="status" className="label">Status</label>
          <select id="status" name="status" defaultValue={sp.status ?? ""} className="input">
            <option value="">All</option>
            {(Object.keys(STATUS_LABELS) as OrderStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="pickup" className="label">Pickup date</label>
          <input id="pickup" name="pickup" type="date" defaultValue={sp.pickup} className="input" />
        </div>
        <div className="flex gap-2">
          <button className="btn-secondary">Filter</button>
          <Link href="/admin/orders" className="btn-secondary">Clear</Link>
        </div>
      </form>

      <form id="stickers" action="/api/admin/stickers" target="_blank" />
      <div className="card overflow-x-auto p-0 sm:p-0">
        <table className="table">
          <thead>
            <tr>
              <th><span className="sr-only">Select</span></th>
              <th>Order</th><th>Status</th><th>Customer</th><th>To</th><th>Pickup</th><th className="text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id} className="hover:bg-slate-50">
                <td><input type="checkbox" name="id" value={o.id} form="stickers" aria-label={`Select ${o.code}`} /></td>
                <td>
                  <Link href={`/admin/orders/${o.id}`} className="link font-mono">{o.code}</Link>
                  {o.tracking_number && <span className="block font-mono text-xs text-slate-500">{o.tracking_number}</span>}
                </td>
                <td><StatusBadge status={o.status} /></td>
                <td>{o.sender_name}<span className="block text-xs text-slate-500">{o.sender_phone}</span></td>
                <td>{o.receiver_name}<span className="block text-xs text-slate-500">{o.country_code}</span></td>
                <td className="whitespace-nowrap">{formatDate(o.pickup_date)}<span className="block text-xs text-slate-500">{o.pickup_slot}{!o.agent_id && o.status === "booked" ? " · no agent" : ""}</span></td>
                <td className="text-right"><Money paise={o.total_paise} /></td>
              </tr>
            ))}
            {orders.length === 0 && (
              <tr><td colSpan={7} className="py-8 text-center text-slate-500">No orders match.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="mt-4 flex items-center justify-between text-sm">
          {page > 1 ? <Link href={qs(page - 1)} className="link">Previous</Link> : <span />}
          <span className="text-slate-500">Page {page} of {pages}</span>
          {page < pages ? <Link href={qs(page + 1)} className="link">Next</Link> : <span />}
        </div>
      )}
    </div>
  );
}
