import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { isMockPayments, serverEnv } from "@/lib/env";
import { recoverPendingPayments } from "@/lib/services/reconciliation";

// Called by Vercel Cron with `Authorization: Bearer $CRON_SECRET`.
export async function GET(request: NextRequest) {
  const secret = serverEnv.cronSecret();
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  if (!secret || given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (isMockPayments()) return NextResponse.json({ skipped: "mock payments" });
  const result = await recoverPendingPayments(3);
  return NextResponse.json(result);
}
