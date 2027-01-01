import { NextResponse, type NextRequest } from "next/server";
import { AuthError, assertRole } from "@/lib/auth";
import { todayIST } from "@/lib/domain/pickup";
import { customsFormFor, customsPdf } from "@/lib/pdf/customs";
import { docOrders } from "@/lib/services/orders";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await assertRole("admin");
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: "forbidden" }, { status: 403 });
    throw e;
  }
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "not found" }, { status: 404 });
  const [order] = await docOrders([id]);
  if (!order) return NextResponse.json({ error: "not found" }, { status: 404 });
  const requested = request.nextUrl.searchParams.get("form");
  const form = requested === "cn22" || requested === "cn23" ? requested : customsFormFor(order);
  const pdf = await customsPdf(order, form, todayIST());
  return new Response(new Uint8Array(pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${form}-${order.code}.pdf"`, "Cache-Control": "private, no-store" },
  });
}
