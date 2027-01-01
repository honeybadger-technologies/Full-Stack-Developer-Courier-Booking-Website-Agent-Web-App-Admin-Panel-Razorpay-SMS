"use server";
import { assertRole, AuthError } from "@/lib/auth";
import { parseBulkWorkbook, type BulkError } from "@/lib/domain/bulk";
import type { ParcelInput } from "@/lib/domain/order-input";
import { computePrice, findSlab } from "@/lib/domain/pricing";
import { createBooking, type BookingResult } from "@/lib/services/booking";
import { getCountries, getRates, getServices, getSettings } from "@/lib/services/catalogue";
import { db } from "@/lib/supabase/admin";

export async function createBookingAction(input: unknown): Promise<BookingResult> {
  let customer;
  try {
    customer = await assertRole("customer");
  } catch (e) {
    if (e instanceof AuthError) return { ok: false, errors: { form: "Please sign in with a customer account to book." } };
    throw e;
  }
  const result = await createBooking(customer, input);
  // Remember the first pickup address as the customer's default.
  if (result.ok && !customer.address1 && typeof input === "object" && input && "sender" in input) {
    const s = (input as { sender: Record<string, string> }).sender;
    await db()
      .from("profiles")
      .update({
        address1: String(s.sender_address1 ?? "").slice(0, 200),
        address2: String(s.sender_address2 ?? "").slice(0, 200),
        city: String(s.sender_city ?? "").slice(0, 100),
        state: String(s.sender_state ?? "").slice(0, 100),
        pincode: String(s.sender_pincode ?? "").slice(0, 6),
      })
      .eq("id", customer.id);
  }
  return result;
}

export type BulkPreview = {
  rows: { row: number; parcel: ParcelInput; totalPaise: number | null; problem?: string }[];
  errors: BulkError[];
  totalPaise: number;
};

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

/** Parses an uploaded workbook and prices each row so the customer can review before paying. */
export async function previewBulkAction(form: FormData): Promise<BulkPreview | { error: string }> {
  try {
    await assertRole("customer");
  } catch {
    return { error: "Please sign in with a customer account." };
  }
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose an Excel file to upload." };
  if (file.size > MAX_UPLOAD_BYTES) return { error: "The file must be smaller than 5 MB." };
  if (!/\.xlsx$/i.test(file.name)) return { error: "Upload an .xlsx file (Excel 2007 or later)." };

  const [countries, services, settings] = await Promise.all([getCountries(), getServices(), getSettings()]);
  const parsed = await parseBulkWorkbook(await file.arrayBuffer(), countries);
  const serviceCodes = new Set(services.map((s) => s.code));
  const rates = new Map(
    await Promise.all(
      [...new Set(parsed.parcels.map((p) => p.parcel.country_code))].map(async (c) => [c, await getRates(c)] as const),
    ),
  );

  let total = 0;
  const rows = parsed.parcels.map(({ row, parcel }) => {
    if (!serviceCodes.has(parcel.service_code)) {
      return { row, parcel, totalPaise: null, problem: `Unknown service "${parcel.service_code}"` };
    }
    const slab = findSlab((rates.get(parcel.country_code) ?? []).filter((r) => r.service_code === parcel.service_code), parcel.declared_weight_g);
    if (!slab) return { row, parcel, totalPaise: null, problem: "Too heavy for this service and country" };
    const price = computePrice(slab.price_paise, settings).total_paise;
    total += price;
    return { row, parcel, totalPaise: price };
  });
  return { rows, errors: parsed.errors, totalPaise: total };
}
