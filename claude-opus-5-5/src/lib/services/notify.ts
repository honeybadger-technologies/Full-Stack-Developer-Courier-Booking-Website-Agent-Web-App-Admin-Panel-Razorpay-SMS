import "server-only";
import { normalizeIndianMobile } from "../domain/format";
import { buildMessage, messageHtml, type NotifyEvent } from "../domain/messages";
import { publicEnv, serverEnv } from "../env";
import { sendEmail, sendSms, type SendResult } from "../integrations/messaging";
import { db } from "../supabase/admin";
import type { Order } from "../db/types";

async function log(orderId: string, channel: "sms" | "email", event: string, recipient: string, r: SendResult) {
  const { error } = await db()
    .from("notifications")
    .insert({
      order_id: orderId,
      channel,
      event,
      recipient,
      status: r.status,
      provider_ref: r.status === "sent" ? r.ref : "",
      error: r.status === "failed" ? r.error : r.status === "skipped" ? r.reason : "",
    });
  if (error) console.error("notification log insert failed", { orderId, event, code: error.code });
}

/**
 * Sends the SMS and email for an order event and records each outcome in `notifications`.
 * Never throws: a failed message must not undo the status change that triggered it.
 */
export async function notifyOrder(
  orderId: string,
  event: NotifyEvent,
  extra: { amountPaise?: number; paymentUrl?: string } = {},
): Promise<void> {
  try {
    const { data: order } = await db().from("orders").select("*").eq("id", orderId).single<Order>();
    if (!order) return;
    const [{ data: profile }, { data: country }] = await Promise.all([
      db().from("profiles").select("full_name, email, phone").eq("id", order.customer_id).single(),
      db().from("countries").select("name").eq("code", order.country_code).single(),
    ]);
    const brand = publicEnv.brandName();
    const msg = buildMessage(event, {
      brand,
      customerName: (profile?.full_name || order.sender_name).split(" ")[0],
      orderCode: order.code,
      countryName: country?.name ?? order.country_code,
      trackUrl: `${publicEnv.siteUrl()}/track/${order.code}`,
      trackingNumber: order.tracking_number,
      ...extra,
    });

    const mobile = normalizeIndianMobile(order.sender_phone) ?? normalizeIndianMobile(profile?.phone ?? "");
    const smsResult: SendResult = mobile
      ? await sendSms({ authKey: serverEnv.msg91AuthKey(), templateId: serverEnv.msg91Template(event) }, mobile, msg.smsVars)
      : { status: "skipped", reason: "no valid mobile number" };
    await log(orderId, "sms", event, mobile ?? order.sender_phone, smsResult);

    const email = profile?.email || order.sender_email;
    const emailResult: SendResult = email
      ? await sendEmail(
          { apiKey: serverEnv.resendApiKey(), from: serverEnv.emailFrom() },
          email,
          msg.subject,
          messageHtml(brand, msg),
          msg.text,
        )
      : { status: "skipped", reason: "no email address" };
    await log(orderId, "email", event, email ?? "", emailResult);
  } catch (e) {
    console.error("notifyOrder failed", { orderId, event, error: e instanceof Error ? e.message : "unknown" });
  }
}
