// Admin reads. These run as the service role (an admin legitimately sees all data), so they are
// plain async functions a server component can call, not RLS-scoped. Kept separate from the domain
// service because the admin surfaces need list + detail views, not the lifecycle mutations.

import "server-only";
import { serviceClient } from "../db/supabase";
import { toCustomerStatus, type CustomerStatus } from "../status/machine";
import type { Order, Parcel, Payment } from "../domain/model";

// Public tracking: the branded tracker is open by design (like a courier's tracking number), so it
// bypasses RLS — but exposes only the ref and a customer-safe status, never PII or internal state.
export interface PublicTrack {
  ref: string;
  status: CustomerStatus;
  updated: string;
}

export async function publicTracking(ref: string): Promise<PublicTrack | undefined> {
  const { data, error } = await serviceClient()
    .from("orders")
    .select("ref, status, updated_at")
    .eq("ref", ref)
    .maybeSingle();
  if (error) throw error;
  if (!data) return undefined;
  const row = data as { ref: string; status: Order["status"]; updated_at: string };
  return { ref: row.ref, status: toCustomerStatus(row.status), updated: row.updated_at };
}

function toOrder(r: unknown): Order {
  const row = r as {
    id: string;
    ref: string;
    customer_id: string;
    status: Order["status"];
    pickup: Order["pickup"];
    created_at: string;
    parcels: unknown[];
  };
  const parcels = (row.parcels ?? []).map((p) => toParcel(p));
  return {
    id: row.id,
    ref: row.ref,
    customerId: row.customer_id,
    customer: { id: row.customer_id, name: "", phone: "", email: "" },
    parcels,
    pickup: row.pickup ?? undefined,
    status: row.status,
    createdAt: row.created_at
  };
}

function toParcel(r: unknown): Parcel {
  const p = r as Record<string, unknown> & {
    id: string;
    ref: string;
    order_id: string;
    receiver: Parcel["receiver"];
    destination_country: string;
    declared_weight_kg: string;
    actual_weight_kg: string | null;
    photo_url: string | null;
    contents: string;
    customs_value_paise: number | null;
    status: Parcel["status"];
    india_post_tracking_number: string | null;
    quote: Parcel["quote"];
    balance: Parcel["balance"];
  };
  return {
    id: p.id,
    ref: p.ref,
    orderId: p.order_id,
    receiver: p.receiver,
    destinationCountry: p.destination_country,
    declaredWeightKg: Number(p.declared_weight_kg),
    actualWeightKg: p.actual_weight_kg === null ? undefined : Number(p.actual_weight_kg),
    photoUrl: p.photo_url ?? undefined,
    contents: p.contents,
    customsValuePaise: p.customs_value_paise ?? undefined,
    status: p.status,
    indiaPostTrackingNumber: p.india_post_tracking_number ?? undefined,
    quote: p.quote,
    balance: p.balance ?? undefined
  };
}

export async function adminOrders(): Promise<Order[]> {
  const { data, error } = await serviceClient().from("orders").select("*, parcels(*)").order("created_at", { ascending: false });
  if (error) throw error;
  return (data as unknown[]).map(toOrder);
}

export async function adminOrder(ref: string): Promise<Order | undefined> {
  const { data, error } = await serviceClient().from("orders").select("*, parcels(*)").eq("ref", ref).maybeSingle();
  if (error) throw error;
  if (!data) return undefined;
  return toOrder(data);
}

export async function adminPayments(orderRef: string): Promise<Payment[]> {
  const { data, error } = await serviceClient()
    .from("payments")
    .select("id, order_id, parcel_id, amount_paise, status, source, kind, gateway_payment_id")
    .eq("order_id", orderRef);
  if (error) throw error;
  return (data as unknown[]).map((r) => {
    const p = r as Record<string, unknown> & {
      id: string;
      order_id: string;
      parcel_id: string | null;
      amount_paise: number;
      status: Payment["status"];
      source: Payment["source"];
      kind: Payment["kind"];
      gateway_payment_id: string | null;
    };
    return {
      id: p.id,
      orderId: p.order_id,
      parcelId: p.parcel_id ?? undefined,
      amountPaise: p.amount_paise,
      status: p.status,
      source: p.source,
      kind: p.kind,
      gatewayPaymentId: p.gateway_payment_id ?? undefined
    };
  });
}
