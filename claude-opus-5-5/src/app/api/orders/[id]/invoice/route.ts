import { NextResponse } from "next/server";
import { getProfile } from "@/lib/auth";
import { publicEnv } from "@/lib/env";
import { invoicePdf } from "@/lib/pdf/invoice";
import { getSettings } from "@/lib/services/catalogue";
import { docOrders } from "@/lib/services/orders";
import { db } from "@/lib/supabase/admin";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const profile = await getProfile();
  if (!profile?.is_active) return NextResponse.json({ error: "sign in required" }, { status: 401 });
  const [order] = await docOrders([id]).catch(() => []);
  const { data: owner } = await db().from("orders").select("customer_id").eq("id", id).maybeSingle();
  // Same 404 for "not yours" and "does not exist", so ids cannot be probed.
  if (!order || !owner || (profile.role !== "admin" && owner.customer_id !== profile.id)) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  if (!order.invoice_no) return NextResponse.json({ error: "invoice not issued yet" }, { status: 409 });

  const [settings, { data: allocations }] = await Promise.all([
    getSettings(),
    db().from("payment_allocations").select("amount_paise, payments(method, status, paid_at, kind)").eq("order_id", id),
  ]);
  const payments = (allocations ?? [])
    .map((a) => ({ ...(a.payments as unknown as { method: string; status: string; paid_at: string | null; kind: string }), amount_paise: a.amount_paise }))
    .filter((p) => p.status === "paid");
  const pdf = await invoicePdf(order, settings, publicEnv.brandName(), payments);
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="invoice-${order.code}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
