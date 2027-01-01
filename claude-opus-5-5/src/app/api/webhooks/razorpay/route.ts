import { NextResponse, type NextRequest } from "next/server";
import { serverEnv } from "@/lib/env";
import { verifyWebhookSignature } from "@/lib/integrations/razorpay";
import { markPaid } from "@/lib/services/payments";
import { db } from "@/lib/supabase/admin";

type Entity = Record<string, unknown> & { id: string };
type WebhookBody = { event: string; payload: Record<string, { entity: Entity } | undefined> };

// Public by design: Razorpay calls this; the HMAC signature over the raw body is the authentication.
export async function POST(request: NextRequest) {
  const raw = await request.text();
  const signature = request.headers.get("x-razorpay-signature") ?? "";
  if (!signature || !verifyWebhookSignature(raw, signature, serverEnv.razorpayWebhookSecret())) {
    return NextResponse.json({ error: "invalid signature" }, { status: 401 });
  }

  let body: WebhookBody;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }

  try {
    await handle(body);
  } catch (e) {
    const message = e instanceof Error ? e.message : "unknown";
    console.error("razorpay webhook failed", { event: body.event, error: message });
    // Amount mismatches will never succeed on retry; everything else (DB hiccups) should be retried.
    if (/amount mismatch|not found|is a refund/.test(message)) return NextResponse.json({ ok: false }, { status: 200 });
    return NextResponse.json({ error: "processing failed" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}

async function findPayment(column: string, value: unknown) {
  if (typeof value !== "string" || !value) return null;
  const { data, error } = await db().from("payments").select("id, status").eq(column, value).maybeSingle();
  if (error) throw new Error(`payment lookup failed: ${error.message}`);
  return data as { id: string; status: string } | null;
}

async function handle(body: WebhookBody) {
  const payment = body.payload.payment?.entity;
  switch (body.event) {
    case "payment.captured":
    case "order.paid": {
      if (!payment) return;
      const ours = await findPayment("razorpay_order_id", payment.order_id);
      if (!ours) return; // Payment-link orders are settled by payment_link.paid.
      await markPaid(ours.id, payment.id, Number(payment.amount), null);
      return;
    }
    case "payment_link.paid": {
      const link = body.payload.payment_link?.entity;
      const ours = await findPayment("razorpay_payment_link_id", link?.id);
      if (!ours || !payment) return;
      await markPaid(ours.id, payment.id, Number(payment.amount), null);
      return;
    }
    case "refund.processed": {
      // Only refunds we started carry our reserved payment id in their notes.
      const refund = body.payload.refund?.entity;
      const paymentId = (refund?.notes as Record<string, string> | undefined)?.payment_id;
      if (!refund || !paymentId || !/^[0-9a-f-]{36}$/i.test(paymentId)) return;
      const { error } = await db().rpc("complete_refund", {
        p_payment_id: paymentId,
        p_razorpay_refund_id: refund.id,
        p_actor: null,
      });
      if (error) throw new Error(`complete_refund failed: ${error.message}`);
      return;
    }
    default:
      return;
  }
}
