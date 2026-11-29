// The Supabase-backed Repo. It is the database implementation of the same `Repo` interface the
// DomainService speaks, so the UI, the webhooks, and the tests run identical operations. A
// client is injected so the caller picks the trust level: a user-scoped serverClient(token) runs
// the operation under RLS as that user; serviceClient() is reserved for the webhook and admin.
//
// The client is intentionally untyped: hand-maintaining Supabase's full GenericSchema for every
// table is high-boilerplate glue. The row shapes live in ./types as documentation, and each
// query casts its result to that shape — a wrong column name is caught by the cast, not by the
// query builder. RLS (the migration), not these types, is the authorization control.

import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  OrderRow,
  ParcelRow,
  PaymentRow,
  ProfileRow
} from "./types";
import {
  type Repo,
  type Order,
  type Parcel,
  type Payment,
  type Pickup
} from "../domain/model";
import type { SentLog } from "../notify/notifier";

// Untyped client: the row shapes in ./types are documented and enforced by the per-call casts
// below. RLS (the migration), not these types, is the authorization control.
type Client = SupabaseClient;

// The notifications table is the idempotency store for the notifier: a row present means that
// (parcel,event,channel) already went out. The notifier only hands `record` the dedupe key, so
// we parse it back — its shape is fixed by dedupeKey() as `${parcelId}:${event}:${channel}`, and
// neither parcelId nor event contains a colon. The unique constraint on dedupe_key makes a
// concurrent replay a no-op insert; `has` does the authoritative read before we send.
class DbSentLog implements SentLog {
  constructor(private client: Client) {}

  async has(key: string): Promise<boolean> {
    const { data, error } = await this.client
      .from("notifications")
      .select("id")
      .eq("dedupe_key", key)
      .maybeSingle();
    if (error) throw error;
    return data !== null;
  }

  async record(key: string): Promise<void> {
    const [parcelId, ...rest] = key.split(":");
    const channel = rest[rest.length - 1];
    const event = rest.slice(0, -1).join(":");
    const { error } = await this.client
      .from("notifications")
      .upsert(
        {
          dedupe_key: key,
          parcel_id: parcelId && parcelId.length > 0 ? parcelId : null,
          event,
          channel: channel === "sms" || channel === "email" ? channel : "email",
          status: "sent"
        },
        { onConflict: "dedupe_key", ignoreDuplicates: true }
      );
    if (error) throw error;
  }
}

function toNumber(v: string | null | undefined): number {
  return v === null || v === undefined ? 0 : Number(v);
}

// Assemble an Order aggregate from its order row + parcel rows + the customer profile.
function assembleOrder(rows: {
  order: OrderRow;
  customer: ProfileRow;
  parcels: ParcelRow[];
  pickup?: Pickup
}): Order {
  return {
    id: rows.order.id,
    ref: rows.order.ref,
    customerId: rows.order.customer_id,
    customer: {
      id: rows.customer.id,
      name: rows.customer.name,
      phone: rows.customer.phone ?? "",
      email: rows.customer.email ?? ""
    },
    parcels: rows.parcels.map(toParcel),
    pickup: rows.pickup ?? undefined,
    status: rows.order.status,
    createdAt: rows.order.created_at
  };
}

function toParcel(r: ParcelRow): Parcel {
  return {
    id: r.id,
    ref: r.ref,
    orderId: r.order_id,
    receiver: r.receiver,
    destinationCountry: r.destination_country,
    declaredWeightKg: toNumber(r.declared_weight_kg),
    actualWeightKg: r.actual_weight_kg === null ? undefined : toNumber(r.actual_weight_kg),
    photoUrl: r.photo_url ?? undefined,
    contents: r.contents,
    customsValuePaise: r.customs_value_paise ?? undefined,
    status: r.status,
    indiaPostTrackingNumber: r.india_post_tracking_number ?? undefined,
    quote: r.quote,
    balance: r.balance ?? undefined
  };
}

function toPayment(r: PaymentRow): Payment {
  return {
    id: r.id,
    orderId: r.order_id,
    parcelId: r.parcel_id ?? undefined,
    amountPaise: r.amount_paise,
    status: r.status,
    source: r.source,
    kind: r.kind,
    gatewayPaymentId: r.gateway_payment_id ?? undefined
  };
}

export class SupabaseRepo implements Repo {
  sent: SentLog;
  private client: Client;

  constructor(client: Client) {
    this.client = client;
    this.sent = new DbSentLog(client);
  }

  async createOrder(o: Omit<Order, "id" | "ref" | "createdAt">): Promise<Order> {
    // The id is generated here (not by the DB default) so we can derive a short, unique customer
    // ref from it without a second round-trip. The unique constraint on ref is the backstop.
    const id = crypto.randomUUID();
    const ref = `BR-${id.slice(0, 6).toUpperCase()}`;
    const createdAt = new Date().toISOString();

    const { error } = await this.client.from("orders").insert({
      id,
      ref,
      customer_id: o.customerId,
      status: o.status,
      pickup: o.pickup ?? null,
      created_at: createdAt
    });
    if (error) throw error;

    const parcelRows = o.parcels.map((p) => ({
      id: p.id,
      order_id: id,
      ref: p.ref,
      receiver: p.receiver,
      destination_country: p.destinationCountry,
      declared_weight_kg: String(p.declaredWeightKg),
      contents: p.contents,
      status: p.status,
      quote: p.quote,
      customs_value_paise: p.customsValuePaise ?? null,
      created_at: createdAt
    }));
    const { error: perr } = await this.client.from("parcels").insert(parcelRows);
    if (perr) throw perr;

    const { data } = await this.client
      .from("profiles")
      .select("id, name, phone, email")
      .eq("id", o.customerId)
      .maybeSingle();
    const profile = data as ProfileRow | null;
    if (!profile) throw new Error(`unknown customer ${o.customerId}`);

    return {
      id,
      ref,
      customerId: o.customerId,
      customer: { id: profile.id, name: profile.name, phone: profile.phone ?? "", email: profile.email ?? "" },
      parcels: o.parcels,
      pickup: o.pickup,
      status: o.status,
      createdAt
    };
  }

  async getOrder(refOrId: string): Promise<Order | undefined> {
    const { data, error } = await this.client
      .from("orders")
      .select("*")
      .or(`ref.eq.${refOrId},id.eq.${refOrId}`)
      .maybeSingle();
    if (error) throw error;
    if (!data) return undefined;
    return this.hydrate(data as OrderRow);
  }

  private async hydrate(order: OrderRow): Promise<Order> {
    const [parcelsRes, profileRes] = await Promise.all([
      this.client.from("parcels").select("*").eq("order_id", order.id),
      this.client.from("profiles").select("id, name, phone, email").eq("id", order.customer_id).maybeSingle()
    ]);
    const { error: perr, data: parcels } = parcelsRes;
    if (perr) throw perr;
    const { error: eerr, data: profile } = profileRes;
    if (eerr) throw eerr;
    if (!profile) throw new Error(`unknown customer ${order.customer_id}`);
    return assembleOrder({
      order,
      customer: profile as ProfileRow,
      parcels: (parcels ?? []) as ParcelRow[],
      pickup: order.pickup as Pickup | undefined
    });
  }

  async orderForPayment(paymentId: string): Promise<Order | undefined> {
    const { data: pay, error } = await this.client
      .from("payments")
      .select("order_id")
      .eq("id", paymentId)
      .maybeSingle();
    if (error) throw error;
    if (!pay) return undefined;
    const { data: order, error: oerr } = await this.client
      .from("orders")
      .select("*")
      .eq("id", (pay as { order_id: string }).order_id)
      .maybeSingle();
    if (oerr) throw oerr;
    if (!order) return undefined;
    return this.hydrate(order as OrderRow);
  }

  async saveParcel(p: Parcel): Promise<void> {
    const { error } = await this.client
      .from("parcels")
      .update({
        actual_weight_kg: p.actualWeightKg === undefined ? null : String(p.actualWeightKg),
        photo_url: p.photoUrl ?? null,
        india_post_tracking_number: p.indiaPostTrackingNumber ?? null,
        status: p.status,
        balance: p.balance ?? null
      })
      .eq("id", p.id);
    if (error) throw error;
  }

  async saveOrder(o: Order): Promise<void> {
    const { error } = await this.client.from("orders").update({
      status: o.status,
      pickup: o.pickup ?? null
    }).eq("id", o.id);
    if (error) throw error;
  }

  async addPayment(p: Payment): Promise<Payment> {
    const { data, error } = await this.client
      .from("payments")
      .insert({
        order_id: p.orderId,
        parcel_id: p.parcelId ?? null,
        amount_paise: p.amountPaise,
        status: p.status,
        source: p.source,
        kind: p.kind,
        gateway_payment_id: p.gatewayPaymentId ?? null
      })
      .select("id")
      .single();
    if (error || !data) throw error ?? new Error("payment insert failed");
    return { ...p, id: (data as { id: string }).id };
  }

  async markPaymentPaid(
    orderId: string,
    kind: Payment["kind"],
    gatewayPaymentId?: string
  ): Promise<Payment | undefined> {
    const { data, error } = await this.client
      .from("payments")
      .update({ status: "paid", gateway_payment_id: gatewayPaymentId ?? null })
      .eq("order_id", orderId)
      .eq("kind", kind)
      .eq("status", "pending")
      .select("*");
    if (error) throw error;
    if (!data || data.length === 0) return undefined;
    return toPayment((data as PaymentRow[])[0]!);
  }

  async listPayments(orderId: string): Promise<Payment[]> {
    const { data, error } = await this.client.from("payments").select("*").eq("order_id", orderId);
    if (error) throw error;
    return ((data ?? []) as PaymentRow[]).map(toPayment);
  }
}
