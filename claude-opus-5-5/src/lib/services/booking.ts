import "server-only";
import { after } from "next/server";
import { bookingSchema, declaredValue, fieldErrors } from "../domain/order-input";
import { isPickupDateAllowed, isServiceablePincode } from "../domain/pickup";
import { computePrice, findSlab } from "../domain/pricing";
import { db } from "../supabase/admin";
import type { Profile } from "../db/types";
import { getCountries, getRates, getServices, getSettings } from "./catalogue";
import { notifyOrder } from "./notify";

export type BookingResult =
  | { ok: true; paymentId: string | null; orderIds: string[]; amountDuePaise: number }
  | { ok: false; errors: Record<string, string> };

/** Validates and prices a booking on the server, then creates its orders and payment atomically. */
export async function createBooking(customer: Profile, raw: unknown, now = new Date()): Promise<BookingResult> {
  const parsed = bookingSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };
  const { sender, pickup, parcels, use_credit } = parsed.data;

  const [settings, services, countries] = await Promise.all([getSettings(), getServices(), getCountries()]);
  const errors: Record<string, string> = {};
  if (!isServiceablePincode(sender.sender_pincode, settings.pickup_pincode_prefixes)) {
    errors["sender.sender_pincode"] = "Sorry, we do not pick up from this pincode yet";
  }
  if (!isPickupDateAllowed(pickup.pickup_date, now, settings.pickup_cutoff_hour)) {
    errors["pickup.pickup_date"] = "Choose one of the available pickup dates";
  }

  const serviceCodes = new Set(services.map((s) => s.code));
  const countryCodes = new Set(countries.map((c) => c.code));
  const usedCountries = [...new Set(parcels.map((p) => p.country_code))].filter((c) => countryCodes.has(c));
  const rateEntries = await Promise.all(usedCountries.map(async (c) => [c, await getRates(c)] as const));
  const ratesByCountry = new Map(rateEntries);

  const orders = parcels.map((p, i) => {
    if (!countryCodes.has(p.country_code)) {
      errors[`parcels.${i}.country_code`] = "We do not ship to this country";
      return null;
    }
    if (!serviceCodes.has(p.service_code)) {
      errors[`parcels.${i}.service_code`] = "Choose an available service";
      return null;
    }
    const rates = (ratesByCountry.get(p.country_code) ?? []).filter((r) => r.service_code === p.service_code);
    const slab = findSlab(rates, p.declared_weight_g);
    if (!slab) {
      errors[`parcels.${i}.declared_weight_g`] = "This service does not carry that weight to this country";
      return null;
    }
    return {
      ...sender,
      ...pickup,
      ...p,
      declared_value_paise: declaredValue(p.items),
      ...computePrice(slab.price_paise, settings),
    };
  });

  if (Object.keys(errors).length) return { ok: false, errors };

  const { data, error } = await db()
    .rpc("create_booking", { p_customer_id: customer.id, p_orders: orders, p_use_credit: use_credit })
    .single<{ razorpay_payment_id: string | null; amount_due_paise: number; order_ids: string[] }>();
  if (error || !data) {
    console.error("create_booking failed", { customer: customer.id, code: error?.code });
    return { ok: false, errors: { form: "We could not save your booking. Please try again." } };
  }

  // Fully covered by account credit: the orders are already booked.
  if (data.amount_due_paise === 0) {
    after(() => Promise.all(data.order_ids.map((id) => notifyOrder(id, "booked"))));
  }
  return { ok: true, paymentId: data.razorpay_payment_id, orderIds: data.order_ids, amountDuePaise: data.amount_due_paise };
}
