import Link from "next/link";
import { requireRole } from "@/lib/auth";

export default async function AgentLayout({ children }: { children: React.ReactNode }) {
  await requireRole(["agent", "admin"], "/agent");
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <nav className="grid grid-cols-2 gap-2">
        <Link href="/agent" className="btn-secondary">Today</Link>
        <Link href="/agent/scan" className="btn-primary">Scan sticker</Link>
      </nav>
      {children}
    </div>
  );
}
