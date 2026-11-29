import { adminOrders } from "@/lib/app/data";
import { AdminBoard } from "./board";
import { requireRole } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

// The admin console. Lists every order (service role) and hands mutations to the client board:
// record a tracking number (→ shipped), advance to delivered, record a bank/cash payment, edit
// rates, and reconcile the ledger against the gateway. This is acceptance criteria 3 + 4.
export default async function AdminPage() {
  await requireRole("admin");
  const orders = await adminOrders();
  return <AdminBoard orders={orders} />;
}
