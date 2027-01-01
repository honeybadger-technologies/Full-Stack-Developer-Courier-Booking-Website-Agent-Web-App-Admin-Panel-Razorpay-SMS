"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertRole } from "@/lib/auth";
import type { OrderStatus } from "@/lib/db/types";
import { rupeesToPaise } from "@/lib/domain/format";
import { NOTIFY_EVENTS, type NotifyEvent } from "@/lib/domain/messages";
import { notifyOrder } from "@/lib/services/notify";
import { OrderError, getOrder, orderBalance, setStatus } from "@/lib/services/orders";
import { OrderSettlementError, cancelSupersededLinks, returnOverpayment } from "@/lib/services/payments";
import { db } from "@/lib/supabase/admin";

export type ActionState = { ok?: boolean; error?: string; message?: string };

function failure(e: unknown): ActionState {
  if (e instanceof OrderError || e instanceof OrderSettlementError) return { error: e.message };
  console.error("admin action failed", { error: e instanceof Error ? e.message : "unknown" });
  return { error: "Something went wrong. Please try again." };
}

const uuid = z.uuid();
const STATUSES: OrderStatus[] = ["pending_payment", "booked", "picked_up", "at_office", "shipped", "delivered", "cancelled"];

export async function assignAgent(_: ActionState, form: FormData): Promise<ActionState> {
  const admin = await assertRole("admin");
  const orderId = uuid.safeParse(form.get("orderId"));
  const agentId = String(form.get("agentId") ?? "");
  if (!orderId.success) return { error: "Invalid order" };
  if (agentId) {
    const { data: agent } = await db().from("profiles").select("role, full_name").eq("id", agentId).maybeSingle();
    if (!agent || agent.role === "customer") return { error: "Choose an agent" };
  }
  const { error } = await db().from("orders").update({ agent_id: agentId || null }).eq("id", orderId.data);
  if (error) return failure(error);
  await db().from("order_events").insert({ order_id: orderId.data, note: agentId ? "Agent assigned" : "Agent unassigned", actor_id: admin.id });
  revalidatePath(`/admin/orders/${orderId.data}`);
  return { ok: true, message: "Agent updated" };
}

export async function updateStatus(_: ActionState, form: FormData): Promise<ActionState> {
  try {
    const admin = await assertRole("admin");
    const orderId = uuid.parse(form.get("orderId"));
    const status = String(form.get("status")) as OrderStatus;
    if (!STATUSES.includes(status)) return { error: "Choose a status" };
    const trackingNumber = String(form.get("tracking_number") ?? "").trim().toUpperCase();
    const note = String(form.get("note") ?? "").trim().slice(0, 500);
    if (trackingNumber && !/^[A-Z0-9-]{6,40}$/.test(trackingNumber)) return { error: "Tracking number looks wrong" };
    const order = await getOrder(orderId);
    if (!order) return { error: "Order not found" };
    if (status === "shipped" && !trackingNumber && !order.tracking_number) {
      return { error: "Enter the tracking number to mark the parcel shipped" };
    }
    const changed = await setStatus(admin, orderId, status, { note, trackingNumber: trackingNumber || undefined });
    if (status === "cancelled") await cancelSupersededLinks(orderId);
    revalidatePath(`/admin/orders/${orderId}`);
    return { ok: true, message: changed ? "Status updated and customer notified" : "Saved" };
  } catch (e) {
    return failure(e);
  }
}

export async function recordPayment(_: ActionState, form: FormData): Promise<ActionState> {
  try {
    const admin = await assertRole("admin");
    const orderId = uuid.parse(form.get("orderId"));
    const method = String(form.get("method"));
    if (method !== "bank_transfer" && method !== "cash") return { error: "Choose bank transfer or cash" };
    const amount = rupeesToPaise(String(form.get("amount") ?? ""));
    if (!amount || amount <= 0) return { error: "Enter the amount received" };
    const reference = String(form.get("reference") ?? "").trim().slice(0, 100);
    if (method === "bank_transfer" && !reference) return { error: "Enter the bank reference (UTR)" };
    const { data, error } = await db().rpc("record_manual_payment", {
      p_order_id: orderId,
      p_method: method,
      p_amount_paise: amount,
      p_reference: reference,
      p_actor: admin.id,
    });
    if (error) return failure(error);
    await cancelSupersededLinks(orderId);
    const booked = ((data ?? []) as (string | Record<string, string>)[]).length > 0;
    if (booked) await notifyOrder(orderId, "booked");
    revalidatePath(`/admin/orders/${orderId}`);
    return { ok: true, message: booked ? "Payment recorded; order is now booked" : "Payment recorded" };
  } catch (e) {
    return failure(e);
  }
}

export async function settleOverpayment(_: ActionState, form: FormData): Promise<ActionState> {
  try {
    const admin = await assertRole("admin");
    const orderId = uuid.parse(form.get("orderId"));
    const how = form.get("how") === "refund" ? "refund" : "credit";
    const balance = await orderBalance(orderId);
    if (balance >= 0) return { error: "This order is not overpaid" };
    const done = await returnOverpayment(orderId, -balance, how, admin.id);
    revalidatePath(`/admin/orders/${orderId}`);
    return { ok: true, message: done === "refund" ? "Refund issued" : how === "refund" ? "Refund not possible for this payment; credited to the customer's account instead" : "Credited to the customer's account" };
  } catch (e) {
    return failure(e);
  }
}

export async function resendNotification(_: ActionState, form: FormData): Promise<ActionState> {
  await assertRole("admin");
  const orderId = uuid.safeParse(form.get("orderId"));
  const event = String(form.get("event")) as NotifyEvent;
  if (!orderId.success || !NOTIFY_EVENTS.includes(event) || event === "balance_due") return { error: "Choose a message" };
  await notifyOrder(orderId.data, event);
  revalidatePath(`/admin/orders/${orderId.data}`);
  return { ok: true, message: "Sent (see the notification log below)" };
}

const agentSchema = z.object({
  full_name: z.string().trim().min(2).max(100),
  email: z.email(),
  phone: z.string().trim().min(10).max(20),
  password: z.string().min(8).max(72),
  role: z.enum(["agent", "admin"]),
});

export async function createStaff(_: ActionState, form: FormData): Promise<ActionState> {
  await assertRole("admin");
  const parsed = agentSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: `Check ${parsed.error.issues[0].path.join(".")}: ${parsed.error.issues[0].message}` };
  const { email, password, full_name, phone, role } = parsed.data;
  const { data, error } = await db().auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name, phone },
  });
  if (error || !data.user) return { error: error?.message ?? "Could not create the account" };
  const { error: roleError } = await db().from("profiles").update({ role, full_name, phone }).eq("id", data.user.id);
  if (roleError) return failure(roleError);
  revalidatePath("/admin/agents");
  return { ok: true, message: `${role === "admin" ? "Admin" : "Agent"} ${full_name} created` };
}

export async function setActive(_: ActionState, form: FormData): Promise<ActionState> {
  const admin = await assertRole("admin");
  const id = uuid.safeParse(form.get("profileId"));
  if (!id.success) return { error: "Invalid user" };
  if (id.data === admin.id) return { error: "You cannot disable your own account" };
  const active = form.get("active") === "true";
  const { error } = await db().from("profiles").update({ is_active: active }).eq("id", id.data);
  if (error) return failure(error);
  // Also block sign-in at the auth layer, not just in our pages.
  await db().auth.admin.updateUserById(id.data, { ban_duration: active ? "none" : "876000h" });
  revalidatePath("/admin/agents");
  revalidatePath("/admin/customers");
  return { ok: true };
}
