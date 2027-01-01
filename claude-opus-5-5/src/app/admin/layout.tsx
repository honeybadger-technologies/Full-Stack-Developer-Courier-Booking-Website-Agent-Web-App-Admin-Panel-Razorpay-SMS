import Link from "next/link";
import { requireRole } from "@/lib/auth";

const LINKS = [
  ["/admin", "Dashboard"],
  ["/admin/orders", "Orders"],
  ["/admin/customers", "Customers"],
  ["/admin/agents", "Staff"],
  ["/admin/payments", "Payments"],
  ["/admin/rates", "Rates & settings"],
  ["/admin/notifications", "Notifications"],
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireRole(["admin"], "/admin");
  return (
    <div className="space-y-6">
      <nav className="-mx-4 flex gap-1 overflow-x-auto border-b border-slate-200 px-4 pb-2 text-sm font-medium">
        {LINKS.map(([href, label]) => (
          <Link key={href} href={href} className="rounded-md px-3 py-1.5 whitespace-nowrap hover:bg-slate-200">
            {label}
          </Link>
        ))}
      </nav>
      {children}
    </div>
  );
}
