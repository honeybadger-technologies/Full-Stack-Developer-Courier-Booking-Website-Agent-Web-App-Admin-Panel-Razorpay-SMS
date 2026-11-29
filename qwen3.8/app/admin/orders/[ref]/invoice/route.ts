// The GST invoice as a printable PDF, auto-filled from the order + its payments. GST is charged on
// the customer-facing service charge at the configured rate; "paid" reflects a settled payment.

import { type NextRequest } from "next/server";
import { invoicePdf } from "@/lib/app/documents";
import { requireRole } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, { params }: { params: { ref: string } }) {
  await requireRole("admin");
  const pdf = await invoicePdf(params.ref);
  return new Response(pdf, {
    headers: { "content-type": "application/pdf", "content-disposition": `inline; filename="${params.ref}-invoice.pdf"` }
  });
}
