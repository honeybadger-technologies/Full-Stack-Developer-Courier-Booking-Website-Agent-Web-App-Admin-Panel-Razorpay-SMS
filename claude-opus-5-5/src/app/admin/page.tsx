import { requireRole } from "@/lib/auth";
import Link from "next/link";
import { Money, PageHeader } from "@/components/ui";
import { todayIST } from "@/lib/domain/pickup";
import { db } from "@/lib/supabase/admin";

export const metadata = { title: "Admin" };

const orders = () => db().from("orders").select("id", { count: "exact", head: true });

export default async function AdminDashboard() {
  await requireRole(["admin"], "/admin");
  const today = todayIST();
  const [pickupsToday, awaitingPayment, awaitingPickup, atOffice, shipped, revenue, balances, overpaid] = await Promise.all([
    orders().eq("pickup_date", today).in("status", ["booked", "picked_up"]),
    orders().eq("status", "pending_payment"),
    orders().eq("status", "booked"),
    orders().eq("status", "at_office"),
    orders().eq("status", "shipped"),
    db().from("payments").select("amount_paise").eq("status", "paid").neq("kind", "refund").neq("method", "credit").gte("paid_at", `${today}T00:00:00+05:30`),
    db().from("orders_with_balance").select("id", { count: "exact", head: true }).gt("balance_paise", 0).neq("status", "pending_payment"),
    db().from("orders_with_balance").select("id", { count: "exact", head: true }).lt("balance_paise", 0),
  ]);
  const todayRevenue = (revenue.data ?? []).reduce((s, p) => s + (p.amount_paise as number), 0);
  const tiles: [string, React.ReactNode, string][] = [
    ["Pickups today", pickupsToday.count ?? 0, `/admin/orders?pickup=${today}`],
    ["Awaiting pickup", awaitingPickup.count ?? 0, "/admin/orders?status=booked"],
    ["At dispatch centre (to ship)", atOffice.count ?? 0, "/admin/orders?status=at_office"],
    ["In transit", shipped.count ?? 0, "/admin/orders?status=shipped"],
    ["Awaiting payment", awaitingPayment.count ?? 0, "/admin/orders?status=pending_payment"],
    ["Orders with balance due", balances.count ?? 0, "/admin/orders?balance=due"],
    ["Overpaid (refund or credit)", overpaid.count ?? 0, "/admin/orders?balance=over"],
    ["Collected today", <Money key="m" paise={todayRevenue} />, "/admin/payments"],
  ];
  return (
    <div>
      <PageHeader title="Dashboard">
        <a href={`/api/admin/stickers?pickup=${today}`} className="btn-primary">Print today&apos;s stickers</a>
      </PageHeader>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {tiles.map(([label, value, href]) => (
          <Link key={label} href={href} className="card hover:border-brand-500">
            <p className="text-sm text-slate-600">{label}</p>
            <p className="mt-1 text-2xl font-bold tabular-nums">{value}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
