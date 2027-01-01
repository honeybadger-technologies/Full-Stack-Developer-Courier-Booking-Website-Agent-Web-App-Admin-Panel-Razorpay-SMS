import "server-only";
import { after } from "next/server";
import type { NotifyEvent } from "../domain/messages";
import { computePrice, findSlab, reweighOutcome } from "../domain/pricing";
import { db } from "../supabase/admin";
import type { Order, OrderStatus, Profile } from "../db/types";
import type { DocOrder } from "../pdf/common";
import { getRates, getSettings } from "./catalogue";
import { notifyOrder } from "./notify";
import { cancelSupersededLinks, createBalanceLink, returnOverpayment } from "./payments";

export const PHOTO_BUCKET = "parcel-photos";
const PHOTO_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
export const MAX_PHOTO_BYTES = 8 * 1024 * 1024;

export class OrderError extends Error {}

export async function getOrder(id: string): Promise<Order | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data } = await db().from("orders").select("*").eq("id", id).maybeSingle();
  return (data as Order | null) ?? null;
}

export async function getOrderByCode(code: string): Promise<Order | null> {
  const clean = code.trim().toUpperCase();
  if (!/^[0-9A-Z]{6,12}$/.test(clean)) return null;
  const { data } = await db().from("orders").select("*").eq("code", clean).maybeSingle();
  return (data as Order | null) ?? null;
}

export async function orderBalance(orderId: string): Promise<number> {
  const { data, error } = await db().from("order_balances").select("balance_paise").eq("order_id", orderId).single();
  if (error) throw error;
  return data.balance_paise as number;
}

const NOTIFY_ON: Partial<Record<OrderStatus, NotifyEvent>> = {
  booked: "booked",
  picked_up: "picked_up",
  shipped: "shipped",
  delivered: "delivered",
};

/** Changes status (with timeline + timestamps) and sends the customer notification for it. */
export async function setStatus(
  actor: Profile,
  orderId: string,
  status: OrderStatus,
  opts: { note?: string; trackingNumber?: string } = {},
): Promise<boolean> {
  const { data, error } = await db().rpc("set_order_status", {
    p_order_id: orderId,
    p_status: status,
    p_note: opts.note ?? "",
    p_tracking_number: opts.trackingNumber ?? null,
    p_actor: actor.id,
  });
  if (error) throw new OrderError(error.code === "55000" ? error.message : "Could not update the order status");
  const changed = data === true;
  const event = NOTIFY_ON[status];
  if (changed && event) after(() => notifyOrder(orderId, event));
  return changed;
}

export type ReweighResult = {
  balancePaise: number;
  outcome: "collect" | "return" | "settled";
  returnedAs?: "refund" | "credit" | "pending_review";
  paymentUrl?: string;
  newTotalPaise: number;
};

async function uploadPhoto(orderId: string, photo: File): Promise<string> {
  const ext = PHOTO_TYPES[photo.type];
  if (!ext) throw new OrderError("Photo must be a JPEG, PNG or WebP image");
  if (photo.size > MAX_PHOTO_BYTES) throw new OrderError("Photo must be smaller than 8 MB");
  const path = `${orderId}/${Date.now()}.${ext}`;
  const { error } = await db()
    .storage.from(PHOTO_BUCKET)
    .upload(path, Buffer.from(await photo.arrayBuffer()), { contentType: photo.type, upsert: false });
  if (error) throw new OrderError("Could not upload the photo, please try again");
  return path;
}

/**
 * Records the weight measured at pickup, reprices the order, and settles the difference:
 * a payment link by SMS when the customer owes more, a credit or refund when they paid too much.
 */
export async function reweigh(actor: Profile, orderId: string, weightG: number, photo: File | null): Promise<ReweighResult> {
  if (!Number.isInteger(weightG) || weightG <= 0 || weightG > 35000) {
    throw new OrderError("Enter the weight in whole grams (max 35 kg)");
  }
  const order = await getOrder(orderId);
  if (!order) throw new OrderError("Order not found");
  if (order.status !== "booked" && order.status !== "picked_up") {
    throw new OrderError("Only paid orders awaiting pickup can be weighed");
  }
  const isAdmin = actor.role === "admin";
  if (!isAdmin) {
    if (order.status !== "booked") throw new OrderError("This parcel has already been picked up. Ask the office to correct the weight.");
    if (order.agent_id && order.agent_id !== actor.id) throw new OrderError("This pickup is assigned to another agent");
  }
  if (!photo && !order.photo_path) throw new OrderError("Take a photo of the parcel");

  const [settings, rates] = await Promise.all([getSettings(), getRates(order.country_code)]);
  const slab = findSlab(rates.filter((r) => r.service_code === order.service_code), weightG);
  if (!slab) throw new OrderError("This weight is over the limit for the booked service. Call the office.");
  const price = computePrice(slab.price_paise, settings);
  const photoPath = photo ? await uploadPhoto(orderId, photo) : null;

  const { data, error } = await db()
    .rpc("record_reweigh", {
      p_order_id: orderId,
      p_actual_weight_g: weightG,
      p_base_rate_paise: price.base_rate_paise,
      p_margin_paise: price.margin_paise,
      p_gst_paise: price.gst_paise,
      p_total_paise: price.total_paise,
      p_photo_path: photoPath,
      p_actor: actor.id,
    })
    .single<{ balance_paise: number; balance_payment_id: string | null }>();
  if (error || !data) throw new OrderError("Could not save the weight, please try again");
  if (!order.agent_id && !isAdmin) {
    await db().from("orders").update({ agent_id: actor.id }).eq("id", orderId).is("agent_id", null);
  }
  after(() => cancelSupersededLinks(orderId));

  const outcome = reweighOutcome(data.balance_paise);
  const result: ReweighResult = { balancePaise: data.balance_paise, outcome: outcome.kind, newTotalPaise: price.total_paise };
  if (outcome.kind === "collect" && data.balance_payment_id) {
    const updated = { ...order, actual_weight_g: weightG };
    result.paymentUrl = await createBalanceLink(updated, data.balance_payment_id, outcome.amount_paise);
    const url = result.paymentUrl;
    after(() => notifyOrder(orderId, "balance_due", { amountPaise: outcome.amount_paise, paymentUrl: url }));
  } else if (outcome.kind === "return") {
    // Money only goes back on an admin's say-so; an agent's lower weight waits for review.
    result.returnedAs = isAdmin
      ? await returnOverpayment(orderId, outcome.amount_paise, settings.overpayment_policy, actor.id)
      : "pending_review";
  }
  return result;
}

export async function photoUrl(path: string | null): Promise<string | null> {
  if (!path) return null;
  const { data } = await db().storage.from(PHOTO_BUCKET).createSignedUrl(path, 600);
  return data?.signedUrl ?? null;
}

/** Orders shaped for the PDF generators, in the order the ids were given. */
export async function docOrders(ids: string[]): Promise<DocOrder[]> {
  if (!ids.length) return [];
  const { data, error } = await db()
    .from("orders")
    .select("*, countries(name), services(name, carrier_service)")
    .in("id", ids);
  if (error) throw error;
  const byId = new Map(
    (data ?? []).map((o) => [
      o.id as string,
      {
        ...(o as Order),
        country_name: (o.countries as { name: string } | null)?.name ?? o.country_code,
        service_name: (o.services as { name: string } | null)?.name ?? o.service_code,
        carrier_service: (o.services as { carrier_service: string } | null)?.carrier_service ?? "",
      } as DocOrder,
    ]),
  );
  return ids.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []));
}
