import { requireRole } from "@/lib/auth";
import Link from "next/link";
import { Money, PageHeader, formatDateTime } from "@/components/ui";
import type { Payment } from "@/lib/db/types";
import { todayIST } from "@/lib/domain/pickup";
import { db } from "@/lib/supabase/admin";
import { ReconcileForm } from "./reconcile-form";

export const metadata = { title: "Payments" };
const PAGE = 50;

type Row = Payment & { profiles: { full_name: string } | null; payment_allocations: { order_id: string; orders: { code: string } | null }[] };

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<{ status?: string; method?: string; page?: string }> }) {
  await requireRole(["admin"], "/admin/payments");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  let q = db()
    .from("payments")
    .select("*, profiles!payments_customer_id_fkey(full_name), payment_allocations(order_id, orders(code))", { count: "exact" })
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE, page * PAGE - 1);
  if (sp.status && ["created", "paid", "failed", "cancelled"].includes(sp.status)) q = q.eq("status", sp.status);
  if (sp.method && ["razorpay", "bank_transfer", "cash", "credit"].includes(sp.method)) q = q.eq("method", sp.method);
  const { data, count, error } = await q;
  if (error) throw error;
  const rows = (data ?? []) as Row[];

  const today = todayIST();
  const monthStart = `${today.slice(0, 8)}01`;
  const { data: totals } = await db().from("payments").select("method, kind, amount_paise").eq("status", "paid").gte("paid_at", `${monthStart}T00:00:00+05:30`);
  const sum = (pred: (p: { method: string; kind: string }) => boolean) =>
    (totals ?? []).filter(pred).reduce((s, p) => s + (p.amount_paise as number), 0);

  return (
    <div className="space-y-6">
      <PageHeader title="Payments" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {([
          ["Razorpay this month", sum((p) => p.method === "razorpay" && p.kind !== "refund")],
          ["Bank transfer / cash", sum((p) => (p.method === "bank_transfer" || p.method === "cash") && p.kind !== "refund")],
          ["Refunded", sum((p) => p.kind === "refund" && p.method === "razorpay")],
          ["Credit issued", sum((p) => p.kind === "refund" && p.method === "credit")],
        ] as [string, number][]).map(([label, v]) => (
          <div key={label} className="card"><p className="text-sm text-slate-600">{label}</p><Money paise={v} className="text-xl font-bold" /></div>
        ))}
      </div>

      <div className="card"><ReconcileForm defaultFrom={monthStart} defaultTo={today} /></div>

      <form className="flex flex-wrap gap-2">
        <select name="status" defaultValue={sp.status ?? ""} className="input w-auto" aria-label="Status">
          <option value="">All statuses</option><option value="paid">Paid</option><option value="created">Awaiting</option><option value="cancelled">Cancelled</option><option value="failed">Failed</option>
        </select>
        <select name="method" defaultValue={sp.method ?? ""} className="input w-auto" aria-label="Method">
          <option value="">All methods</option><option value="razorpay">Razorpay</option><option value="bank_transfer">Bank transfer</option><option value="cash">Cash</option><option value="credit">Account credit</option>
        </select>
        <button className="btn-secondary">Filter</button>
      </form>

      <div className="card overflow-x-auto p-0 sm:p-0">
        <table className="table">
          <thead><tr><th>Created</th><th>Customer</th><th>Orders</th><th>Kind</th><th>Method</th><th>Status</th><th>Reference</th><th className="text-right">Amount</th></tr></thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id}>
                <td className="whitespace-nowrap">{formatDateTime(p.created_at)}</td>
                <td>{p.profiles?.full_name}</td>
                <td>
                  {p.payment_allocations.slice(0, 3).map((a) => (
                    <Link key={a.order_id} href={`/admin/orders/${a.order_id}`} className="link mr-1 font-mono text-xs">{a.orders?.code}</Link>
                  ))}
                  {p.payment_allocations.length > 3 && <span className="text-xs text-slate-500">+{p.payment_allocations.length - 3}</span>}
                </td>
                <td>{p.kind}</td><td>{p.method.replace("_", " ")}</td>
                <td className={p.status === "paid" ? "text-emerald-700" : p.status === "created" ? "text-amber-700" : "text-slate-500"}>{p.status}</td>
                <td className="font-mono text-xs">{p.razorpay_payment_id ?? p.razorpay_refund_id ?? p.reference ?? ""}{p.razorpay_order_id && <span className="block text-slate-400">{p.razorpay_order_id}</span>}</td>
                <td className="text-right"><Money paise={p.kind === "refund" ? -p.amount_paise : p.amount_paise} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm text-slate-500">
        {count ?? 0} payments
        {page > 1 && <> · <Link className="link" href={`?status=${sp.status ?? ""}&method=${sp.method ?? ""}&page=${page - 1}`}>newer</Link></>}
        {page * PAGE < (count ?? 0) && <> · <Link className="link" href={`?status=${sp.status ?? ""}&method=${sp.method ?? ""}&page=${page + 1}`}>older</Link></>}
      </p>
    </div>
  );
}
