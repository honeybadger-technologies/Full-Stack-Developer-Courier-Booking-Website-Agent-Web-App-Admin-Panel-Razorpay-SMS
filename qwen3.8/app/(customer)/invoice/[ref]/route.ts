// The customer's downloadable GST invoice. Guarded by ownership: an authenticated customer can
// download only an invoice whose order is theirs (customerId === the session user). The brand is
// the only name on the document; the agency identity is not shown.

import { type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth/session";
import { adminOrder } from "@/lib/app/data";
import { invoicePdf } from "@/lib/app/documents";

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, { params }: { params: { ref: string } }) {
  const u = await requireUser();
  const order = await adminOrder(params.ref);
  // Enforce ownership at the application layer (the read is via the service role for the join).
  if (!order || order.customerId !== u.id) {
    return new Response("not found", { status: 404 });
  }
  const pdf = await invoicePdf(params.ref);
  return new Response(pdf, {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `inline; filename="${params.ref}-invoice.pdf"`
    }
  });
}
