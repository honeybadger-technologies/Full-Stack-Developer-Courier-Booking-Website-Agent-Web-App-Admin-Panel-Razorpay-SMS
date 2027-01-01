import { requireRole } from "@/lib/auth";
import Link from "next/link";
import { PageHeader, formatDateTime } from "@/components/ui";
import type { NotificationRow } from "@/lib/db/types";
import { db } from "@/lib/supabase/admin";

export const metadata = { title: "Notifications" };
const PAGE = 100;

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<{ status?: string; page?: string }> }) {
  await requireRole(["admin"], "/admin/notifications");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  let q = db().from("notifications").select("*, orders(id, code)", { count: "exact" }).order("created_at", { ascending: false }).range((page - 1) * PAGE, page * PAGE - 1);
  if (sp.status === "sent" || sp.status === "failed" || sp.status === "skipped") q = q.eq("status", sp.status);
  const { data, count } = await q;
  const rows = (data ?? []) as (NotificationRow & { orders: { id: string; code: string } | null })[];
  return (
    <div>
      <PageHeader title="Notification log">
        {["", "sent", "failed", "skipped"].map((s) => (
          <Link key={s} href={s ? `?status=${s}` : "?"} className="btn-secondary px-3 py-1.5">{s || "All"}</Link>
        ))}
      </PageHeader>
      <div className="card overflow-x-auto p-0 sm:p-0">
        <table className="table">
          <thead><tr><th>Time</th><th>Order</th><th>Event</th><th>Channel</th><th>To</th><th>Status</th><th>Detail</th></tr></thead>
          <tbody>
            {rows.map((n) => (
              <tr key={n.id}>
                <td className="whitespace-nowrap">{formatDateTime(n.created_at)}</td>
                <td>{n.orders && <Link href={`/admin/orders/${n.orders.id}`} className="link font-mono">{n.orders.code}</Link>}</td>
                <td>{n.event}</td><td>{n.channel}</td><td>{n.recipient}</td>
                <td className={n.status === "failed" ? "text-red-700" : n.status === "sent" ? "text-emerald-700" : "text-slate-500"}>{n.status}</td>
                <td className="text-xs text-slate-500">{n.error || n.provider_ref}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-sm text-slate-500">{count ?? 0} messages{page > 1 && <> · <Link className="link" href={`?status=${sp.status ?? ""}&page=${page - 1}`}>newer</Link></>}{page * PAGE < (count ?? 0) && <> · <Link className="link" href={`?status=${sp.status ?? ""}&page=${page + 1}`}>older</Link></>}</p>
    </div>
  );
}
