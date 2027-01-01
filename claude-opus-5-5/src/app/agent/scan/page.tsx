import { requireRole } from "@/lib/auth";
import { Scanner } from "./scanner";

export const metadata = { title: "Scan sticker" };

export default async function ScanPage() {
  await requireRole(["agent", "admin"], "/agent/scan");
  return <Scanner />;
}
