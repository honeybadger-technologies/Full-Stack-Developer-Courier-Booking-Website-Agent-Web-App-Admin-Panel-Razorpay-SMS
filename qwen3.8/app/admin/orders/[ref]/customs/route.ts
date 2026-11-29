// The CN22 / CN23 customs declaration as a printable PDF, auto-filled from the parcel + sender.
// CN23 for small low-value parcels, CN22 above the threshold — the choice is made in documents/data.

import { type NextRequest } from "next/server";
import { customsPdf } from "@/lib/app/documents";
import { requireRole } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  { params }: { params: { ref: string } }
) {
  await requireRole("admin");
  const pdf = await customsPdf(params.ref, req.nextUrl.searchParams.get("parcel") ?? undefined);
  return new Response(pdf, {
    headers: { "content-type": "application/pdf", "content-disposition": `inline; filename="${params.ref}-customs.pdf"` }
  });
}
