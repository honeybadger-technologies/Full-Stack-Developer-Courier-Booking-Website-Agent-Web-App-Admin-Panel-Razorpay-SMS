import { requireRole } from "@/lib/auth";
import { ActionForm } from "@/components/action-form";
import { PageHeader } from "@/components/ui";
import type { Profile } from "@/lib/db/types";
import { todayIST } from "@/lib/domain/pickup";
import { db } from "@/lib/supabase/admin";
import { createStaff, setActive } from "../actions";

export const metadata = { title: "Staff" };

export default async function StaffPage() {
  await requireRole(["admin"], "/admin/agents");
  const [{ data }, { data: today }] = await Promise.all([
    db().from("profiles").select("*").in("role", ["agent", "admin"]).order("role").order("full_name"),
    db().from("orders").select("agent_id").eq("pickup_date", todayIST()).in("status", ["booked", "picked_up"]),
  ]);
  const staff = (data ?? []) as Profile[];
  const load = new Map<string, number>();
  for (const o of today ?? []) if (o.agent_id) load.set(o.agent_id, (load.get(o.agent_id) ?? 0) + 1);

  return (
    <div className="space-y-6">
      <PageHeader title="Agents and admins" />
      <div className="card overflow-x-auto p-0 sm:p-0">
        <table className="table">
          <thead><tr><th>Name</th><th>Role</th><th>Email</th><th>Phone</th><th>Open pickups today</th><th>Status</th><th /></tr></thead>
          <tbody>
            {staff.map((s) => (
              <tr key={s.id}>
                <td>{s.full_name}</td><td>{s.role}</td><td>{s.email}</td><td>{s.phone}</td><td>{load.get(s.id) ?? 0}</td>
                <td>{s.is_active ? "Active" : "Disabled"}</td>
                <td>
                  <ActionForm action={setActive} submit={s.is_active ? "Disable" : "Enable"} buttonClass="btn-secondary px-3 py-1">
                    <input type="hidden" name="profileId" value={s.id} />
                    <input type="hidden" name="active" value={String(!s.is_active)} />
                  </ActionForm>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="card max-w-xl">
        <h2 className="mb-3">Add staff member</h2>
        <ActionForm action={createStaff} submit="Create account">
          <div className="grid gap-3 sm:grid-cols-2">
            <input name="full_name" className="input" placeholder="Full name" required aria-label="Full name" />
            <input name="phone" className="input" placeholder="Mobile" required aria-label="Mobile" />
            <input name="email" type="email" className="input" placeholder="Email (login)" required aria-label="Email" />
            <input name="password" type="password" minLength={8} className="input" placeholder="Temporary password" required aria-label="Temporary password" autoComplete="new-password" />
            <select name="role" className="input" aria-label="Role">
              <option value="agent">Pickup agent</option>
              <option value="admin">Admin</option>
            </select>
          </div>
        </ActionForm>
        <p className="mt-2 text-xs text-slate-500">Agents sign in at /staff/login on their phone.</p>
      </div>
    </div>
  );
}
