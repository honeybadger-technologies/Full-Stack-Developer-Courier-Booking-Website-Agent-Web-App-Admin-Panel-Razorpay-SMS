// Public pricing endpoint. GET /api/quote?country=US&weight=0.3 → a quote. No auth: the
// calculator is open so a customer sees the cost before booking.

import { NextResponse, type NextRequest } from "next/server";
import { priceParcel } from "@/lib/app/quote";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const country = searchParams.get("country") ?? "";
  const weight = Number(searchParams.get("weight") ?? "");
  if (!country || !Number.isFinite(weight)) {
    return NextResponse.json({ ok: false, code: "BAD_INPUT", message: "country and weight are required" }, { status: 400 });
  }
  const result = await priceParcel(country, weight);
  if (!result.ok) {
    return NextResponse.json(result, { status: 400 });
  }
  return NextResponse.json(result);
}
