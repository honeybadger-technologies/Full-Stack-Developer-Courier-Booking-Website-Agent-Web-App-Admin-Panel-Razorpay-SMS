// The A6 sticker as a printable PDF. The admin opens it in the browser's print dialog; the QR on
// it resolves to the branded tracker (never an India Post URL).

import { type NextRequest } from "next/server";
import { stickerPdf } from "@/lib/app/documents";
import { requireRole } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  { params }: { params: { ref: string } }
) {
  await requireRole("admin");
  const pdf = await stickerPdf(params.ref, req.nextUrl.searchParams.get("parcel") ?? undefined);
  return new Response(pdf, {
    headers: { "content-type": "application/pdf", "content-disposition": `inline; filename="${params.ref}-sticker.pdf"` }
  });
}
