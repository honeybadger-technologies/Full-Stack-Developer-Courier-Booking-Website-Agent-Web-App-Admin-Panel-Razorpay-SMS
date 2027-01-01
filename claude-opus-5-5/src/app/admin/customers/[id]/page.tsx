import { requireRole } from "@/lib/auth";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { Dl, Money, PageHeader, StatusBadge, formatDate } from "@/components/ui";
import type { Order, Profile } from "@/lib/db/types";
import { creditBalance } from "@/lib/services/customers";
import { db } from "@/lib/supabase/admin";
import { setActive } from "../../actions";

export const metadata = { title: "Customer" };

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole(["admin"], "/admin/customers");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { data: customer } = await db().from("profiles").select("*").eq("id", id).maybeSingle<Profile>();
  if (!customer) notFound();
  const [{ data: orders }, credit, { data: ledger }] = await Promise.all([
    db().from("orders").select("id, code, status, country_code, total_paise, created_at").eq("customer_id", id).order("created_at", { ascending: false }).limit(100),
    creditBalance(id),
    db().from("credit_ledger").select("*").eq("customer_id", id).order("created_at", { ascending: false }).limit(20),
  ]);
  return (
    <div className="space-y-6">
      <Link href="/admin/customers" className="link text-sm">← Customers</Link>
      <PageHeader title={customer.full_name || customer.email} />
      <div className="grid gap-6 md:grid-cols-2">
        <div className="card space-y-3">
          <Dl rows={[
            ["Email", customer.email], ["Phone", customer.phone],
            ["Address", [customer.address1, customer.address2, customer.city, customer.state, customer.pincode].filter(Boolean).join(", ") || "—"],
            ["Joined", formatDate(customer.created_at)], ["Account credit", <Money key="c" paise={credit} />],
          ]} />
          <ActionForm action={setActive} submit={customer.is_active ? "Disable account" : "Enable account"} buttonClass={customer.is_active ? "btn-danger" : "btn-secondary"} confirm={customer.is_active ? "Disable this customer?" : undefined}>
            <input type="hidden" name="profileId" value={customer.id} />
            <input type="hidden" name="active" value={String(!customer.is_active)} />
          </ActionForm>
        </div>
        <div className="card">
          <h2 className="mb-2">Credit history</h2>
          <ul className="space-y-1 text-sm">
            {(ledger ?? []).map((l) => (
              <li key={l.id} className="flex justify-between"><span>{formatDate(l.created_at)} · {l.reason}</span><Money paise={l.amount_paise} /></li>
            ))}
            {(ledger ?? []).length === 0 && <li className="text-slate-500">None</li>}
          </ul>
        </div>
      </div>
      <div className="card overflow-x-auto">
        <h2 className="mb-2">Orders</h2>
        <table className="table">
          <thead><tr><th>Order</th><th>Status</th><th>To</th><th>Date</th><th className="text-right">Total</th></tr></thead>
          <tbody>
            {((orders ?? []) as Order[]).map((o) => (
              <tr key={o.id}>
                <td><Link href={`/admin/orders/${o.id}`} className="link font-mono">{o.code}</Link></td>
                <td><StatusBadge status={o.status} /></td><td>{o.country_code}</td><td>{formatDate(o.created_at)}</td>
                <td className="text-right"><Money paise={o.total_paise} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
