import { NextResponse, type NextRequest } from "next/server";
import { AuthError, assertRole } from "@/lib/auth";
import { publicEnv } from "@/lib/env";
import { stickersPdf } from "@/lib/pdf/sticker";
import { docOrders } from "@/lib/services/orders";
import { db } from "@/lib/supabase/admin";

const MAX = 300;

/** ?id=…&id=… for chosen orders, or ?pickup=YYYY-MM-DD for every paid order on that pickup date. */
export async function GET(request: NextRequest) {
  try {
    await assertRole("admin");
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: "forbidden" }, { status: 403 });
    throw e;
  }
  const params = request.nextUrl.searchParams;
  let ids = params.getAll("id").filter((i) => /^[0-9a-f-]{36}$/i.test(i));
  const pickup = params.get("pickup");
  if (!ids.length && pickup && /^\d{4}-\d{2}-\d{2}$/.test(pickup)) {
    const { data } = await db().from("orders").select("id").eq("pickup_date", pickup).in("status", ["booked", "picked_up"]).order("pickup_slot").limit(MAX);
    ids = (data ?? []).map((r) => r.id as string);
  }
  if (!ids.length) return NextResponse.json({ error: "no orders selected" }, { status: 400 });
  if (ids.length > MAX) return NextResponse.json({ error: `print at most ${MAX} at a time` }, { status: 400 });

  const orders = await docOrders(ids);
  if (!orders.length) return NextResponse.json({ error: "not found" }, { status: 404 });
  const pdf = await stickersPdf(orders, publicEnv.brandName());
  const name = orders.length === 1 ? `sticker-${orders[0].code}` : `stickers-${pickup ?? orders.length}`;
  return new Response(new Uint8Array(pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${name}.pdf"`, "Cache-Control": "private, no-store" },
  });
}
