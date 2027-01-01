"use server";
import { revalidatePath } from "next/cache";
import { assertRole } from "@/lib/auth";
import { OrderError, getOrder, reweigh, setStatus, type ReweighResult } from "@/lib/services/orders";
import { db } from "@/lib/supabase/admin";

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

function fail(e: unknown): { ok: false; error: string } {
  if (e instanceof OrderError) return { ok: false, error: e.message };
  console.error("agent action failed", { error: e instanceof Error ? e.message : "unknown" });
  return { ok: false, error: "Something went wrong. Please try again." };
}

export async function claimOrder(orderId: string): Promise<Result> {
  const agent = await assertRole("agent", "admin");
  const { data, error } = await db()
    .from("orders")
    .update({ agent_id: agent.id })
    .eq("id", orderId)
    .is("agent_id", null)
    .select("code")
    .maybeSingle();
  if (error) return fail(error);
  if (!data) return { ok: false, error: "Another agent already has this pickup" };
  await db().from("order_events").insert({ order_id: orderId, note: `Assigned to ${agent.full_name || "agent"}`, actor_id: agent.id });
  revalidatePath("/agent");
  return { ok: true };
}

export async function reweighAction(form: FormData): Promise<Result<{ result: ReweighResult }>> {
  try {
    const agent = await assertRole("agent", "admin");
    const orderId = String(form.get("orderId") ?? "");
    const weight = Number(form.get("weight_g"));
    const photo = form.get("photo");
    const result = await reweigh(agent, orderId, weight, photo instanceof File && photo.size > 0 ? photo : null);
    revalidatePath(`/agent`);
    return { ok: true, result };
  } catch (e) {
    return fail(e);
  }
}

export async function markPickedUp(orderId: string): Promise<Result> {
  try {
    const agent = await assertRole("agent", "admin");
    const order = await getOrder(orderId);
    if (!order) throw new OrderError("Order not found");
    if (order.status !== "booked") throw new OrderError("Only booked orders can be picked up");
    if (!order.actual_weight_g || !order.photo_path) throw new OrderError("Record the weight and photo first");
    if (agent.role !== "admin" && order.agent_id && order.agent_id !== agent.id) throw new OrderError("This pickup is assigned to another agent");
    if (!order.agent_id) await db().from("orders").update({ agent_id: agent.id }).eq("id", orderId).is("agent_id", null);
    await setStatus(agent, orderId, "picked_up");
    revalidatePath("/agent");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function markHandedOver(orderId: string): Promise<Result> {
  try {
    const agent = await assertRole("agent", "admin");
    const order = await getOrder(orderId);
    if (!order) throw new OrderError("Order not found");
    if (order.status !== "picked_up") throw new OrderError("Mark the parcel picked up first");
    if (agent.role !== "admin" && order.agent_id !== agent.id) throw new OrderError("This parcel is assigned to another agent");
    await setStatus(agent, orderId, "at_office", { note: "Handed over at the office" });
    revalidatePath("/agent");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export type SearchHit = { code: string; sender_name: string; sender_phone: string; sender_city: string; status: string; pickup_date: string };

/** Fallback when a sticker will not scan: order code, phone digits, or part of the sender's name. */
export async function searchOrders(q: string): Promise<SearchHit[]> {
  await assertRole("agent", "admin");
  const term = q.trim().slice(0, 60);
  if (term.length < 3) return [];
  const cols = "code, sender_name, sender_phone, sender_city, status, pickup_date";
  const base = () => db().from("orders").select(cols).in("status", ["booked", "picked_up"]).order("pickup_date").limit(20);
  const digits = term.replace(/\D/g, "");
  const escaped = term.replace(/[\\%_]/g, (c) => `\\${c}`);
  const queries = [base().eq("code", term.toUpperCase()), base().ilike("sender_name", `%${escaped}%`)];
  if (digits.length >= 4) queries.push(base().ilike("sender_phone", `%${digits}%`));
  const results = await Promise.all(queries);
  const seen = new Map<string, SearchHit>();
  for (const r of results) for (const row of (r.data ?? []) as SearchHit[]) seen.set(row.code, row);
  return [...seen.values()];
}
