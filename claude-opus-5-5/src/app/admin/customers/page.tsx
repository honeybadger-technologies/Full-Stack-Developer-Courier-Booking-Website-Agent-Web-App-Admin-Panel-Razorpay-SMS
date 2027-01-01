import { requireRole } from "@/lib/auth";
import Link from "next/link";
import { PageHeader, formatDate } from "@/components/ui";
import type { Profile } from "@/lib/db/types";
import { db } from "@/lib/supabase/admin";

export const metadata = { title: "Customers" };
const PAGE = 50;

export default async function Customers({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  await requireRole(["admin"], "/admin/customers");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  let query = db().from("profiles").select("*", { count: "exact" }).eq("role", "customer").order("created_at", { ascending: false }).range((page - 1) * PAGE, page * PAGE - 1);
  const q = (sp.q ?? "").replace(/[^\p{L}\p{N} @.+-]/gu, "").trim().slice(0, 60);
  if (q) query = query.or(`full_name.ilike.*${q}*,email.ilike.*${q}*,phone.ilike.*${q}*`);
  const { data, count } = await query;
  const customers = (data ?? []) as Profile[];
  const pages = Math.ceil((count ?? 0) / PAGE);
  return (
    <div>
      <PageHeader title={`Customers (${count ?? 0})`} />
      <form className="mb-4 flex gap-2">
        <input name="q" defaultValue={sp.q} className="input max-w-sm" placeholder="Name, email or phone" aria-label="Search customers" />
        <button className="btn-secondary">Search</button>
      </form>
      <div className="card overflow-x-auto p-0 sm:p-0">
        <table className="table">
          <thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>City</th><th>Joined</th><th>Status</th></tr></thead>
          <tbody>
            {customers.map((c) => (
              <tr key={c.id}>
                <td><Link href={`/admin/customers/${c.id}`} className="link">{c.full_name || "—"}</Link></td>
                <td>{c.email}</td><td>{c.phone}</td><td>{c.city}</td><td>{formatDate(c.created_at)}</td>
                <td>{c.is_active ? "Active" : "Disabled"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="mt-4 flex justify-between text-sm">
          {page > 1 ? <Link className="link" href={`?q=${encodeURIComponent(sp.q ?? "")}&page=${page - 1}`}>Previous</Link> : <span />}
          {page < pages && <Link className="link" href={`?q=${encodeURIComponent(sp.q ?? "")}&page=${page + 1}`}>Next</Link>}
        </div>
      )}
    </div>
  );
}
