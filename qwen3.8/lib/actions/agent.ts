"use server";
// The agent flow: scan a sticker (→ order ref), record the actual weight + a photo, and reconcile.
// A heavier parcel opens a balance charge (the customer pays via the SMS link); a lighter one a
// credit. Runs RLS-as-agent; the agent only sees pickups assigned to them.

import "server-only";
import { requireRole, serverSupabase } from "../auth/session";
import { makeService } from "../app/service";
import { sendEvents } from "../app/notify";
import type { Order, Payment } from "../domain/model";

// The agent captures the parcel photo on their phone and we store it in the public `parcels`
// bucket, returning the URL to attach to the parcel. RLS-as-agent; the bucket is public so the
// URL is reachable without auth.
export async function uploadPhoto(formData: FormData): Promise<{ url: string }> {
  await requireRole("agent");
  const file = formData.get("photo");
  if (!(file instanceof File)) throw new Error("no photo in the request");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const path = `pickup-${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "")}`;
  const { error } = await serverSupabase().storage.from("parcels").upload(path, bytes, {
    contentType: file.type || "image/jpeg",
    upsert: false
  });
  if (error) throw error;
  const { data } = serverSupabase().storage.from("parcels").getPublicUrl(path);
  return { url: data.publicUrl };
}

// Record the pickup for every parcel in the order: actual weight + photo, then reconcile.
export async function recordPickup(
  orderRef: string,
  actualWeightKgByParcel: Record<string, number>,
  photoUrlByParcel: Record<string, string>
): Promise<{ order: Order; balances: Payment[] }> {
  const agent = await requireRole("agent");
  const svc = await makeService(agent);
  const { order, events, balances } = await svc.recordPickup(
    orderRef,
    actualWeightKgByParcel,
    photoUrlByParcel,
    { id: agent.id, name: agent.name }
  );
  // Notify "picked_up" for each parcel, and "balance_due" for any charge the customer must pay.
  await sendEvents(events, svc.sent);
  return { order, balances };
}

// The agent hands the parcel to the post office: picked_up -> at_office.
export async function handToOffice(orderRef: string): Promise<void> {
  const agent = await requireRole("agent");
  const svc = await makeService(agent);
  await svc.handToOffice(orderRef);
}

// The pickups assigned to this agent, today, in scheduled state.
export async function todaysPickups(): Promise<Order[]> {
  const agent = await requireRole("agent");
  // RLS scopes the read to orders whose pickup names this agent.
  const { data, error } = await serverSupabase().from("orders").select("*, parcels(*)");
  if (error) throw error;
  return (data as unknown[]) as Order[];
}
