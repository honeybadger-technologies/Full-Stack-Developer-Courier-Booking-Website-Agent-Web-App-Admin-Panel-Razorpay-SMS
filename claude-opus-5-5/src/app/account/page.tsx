import Link from "next/link";
import { Money, Notice, PageHeader, StatusBadge, formatDate } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import type { Order, Payment } from "@/lib/db/types";
import { creditBalance } from "@/lib/services/customers";
import { createSupabaseServer } from "@/lib/supabase/server";

export const metadata = { title: "My account" };

const PAGE = 20;

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ paid?: string; booked?: string; page?: string }> }) {
  const profile = await requireRole(["customer"], "/account");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  // Reads go through the user's own session, so RLS scopes them to this customer.
  const supabase = await createSupabaseServer();
  const [{ data: orders, count }, { data: open }, credit] = await Promise.all([
    supabase
      .from("orders")
      .select("id, code, status, country_code, receiver_name, total_paise, pickup_date, created_at", { count: "exact" })
      .order("created_at", { ascending: false })
      .range((page - 1) * PAGE, page * PAGE - 1),
    supabase.from("payments").select("id, kind, amount_paise, created_at").eq("status", "created").eq("method", "razorpay").order("created_at", { ascending: false }),
    creditBalance(profile.id),
  ]);
  const rows = (orders ?? []) as Pick<Order, "id" | "code" | "status" | "country_code" | "receiver_name" | "total_paise" | "pickup_date">[];
  const due = (open ?? []) as Pick<Payment, "id" | "kind" | "amount_paise" | "created_at">[];
  const pages = Math.ceil((count ?? 0) / PAGE);

  return (
    <div className="space-y-6">
      <PageHeader title={`Hello, ${profile.full_name.split(" ")[0] || "there"}`}>
        <Link href="/book" className="btn-primary">Book a parcel</Link>
        <Link href="/account/profile" className="btn-secondary">Profile</Link>
      </PageHeader>
      {sp.paid && <Notice tone="success">Payment received. Your booking is confirmed and we have sent you an SMS and email.</Notice>}
      {sp.booked && <Notice tone="success">Booking confirmed.</Notice>}
      {credit > 0 && <Notice>You have <Money paise={credit} /> account credit. It is applied automatically to your next booking.</Notice>}

      {due.length > 0 && (
        <div className="card space-y-3">
          <h2>Payments due</h2>
          {due.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm">{p.kind === "balance" ? "Weight difference balance" : "Booking payment"} · {formatDate(p.created_at)}</span>
              <Link href={`/checkout/${p.id}`} className="btn-primary">Pay <Money paise={p.amount_paise} /></Link>
            </div>
          ))}
        </div>
      )}

      <div className="card">
        <h2 className="mb-3">Your bookings</h2>
        {rows.length === 0 ? (
          <p className="text-sm text-slate-600">No bookings yet. <Link href="/book" className="link">Book your first parcel</Link>.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {rows.map((o) => (
              <li key={o.id}>
                <Link href={`/account/orders/${o.id}`} className="flex flex-wrap items-center justify-between gap-2 py-3 hover:bg-slate-50">
                  <span>
                    <span className="font-mono font-semibold">{o.code}</span>
                    <span className="block text-sm text-slate-600">To {o.receiver_name}, {o.country_code} · pickup {formatDate(o.pickup_date)}</span>
                  </span>
                  <span className="flex items-center gap-3">
                    <Money paise={o.total_paise} className="text-sm" />
                    <StatusBadge status={o.status} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {pages > 1 && (
          <div className="mt-4 flex justify-between text-sm">
            {page > 1 ? <Link href={`/account?page=${page - 1}`} className="link">Newer</Link> : <span />}
            {page < pages && <Link href={`/account?page=${page + 1}`} className="link">Older</Link>}
          </div>
        )}
      </div>
    </div>
  );
}
