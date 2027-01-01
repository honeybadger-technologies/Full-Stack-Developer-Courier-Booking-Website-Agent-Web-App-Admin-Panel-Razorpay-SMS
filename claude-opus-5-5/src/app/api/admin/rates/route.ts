import { NextResponse } from "next/server";
import { AuthError, assertRole } from "@/lib/auth";
import { buildRatesWorkbook, type RateRow } from "@/lib/domain/rates-sheet";
import { db } from "@/lib/supabase/admin";

export async function GET() {
  try {
    await assertRole("admin");
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: "forbidden" }, { status: 403 });
    throw e;
  }
  const rows: RateRow[] = [];
  // PostgREST caps a response at 1,000 rows by default, so page through.
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db()
      .from("rates")
      .select("country_code, service_code, max_weight_g, price_paise")
      .order("country_code").order("service_code").order("max_weight_g")
      .range(from, from + 999);
    if (error) throw error;
    rows.push(...((data ?? []) as RateRow[]));
    if (!data || data.length < 1000) break;
  }
  return new Response(new Uint8Array(await buildRatesWorkbook(rows)), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="rates.xlsx"',
      "Cache-Control": "private, no-store",
    },
  });
}
