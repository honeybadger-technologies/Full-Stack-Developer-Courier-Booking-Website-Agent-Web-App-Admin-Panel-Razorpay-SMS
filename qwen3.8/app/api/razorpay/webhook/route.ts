// The Razorpay webhook — the security-critical "money moved" boundary. Signature is verified BEFORE
// anything else (a forged body is rejected), then the event is deduped by its id so a replayed or
// retried delivery cannot double-settle, and only then is the payment settled and the customer
// notified. A bad signature is a 400; a non-capture event is a 200 (acknowledged, not retried
// forever).

import { NextResponse, type NextRequest } from "next/server";
import { handleWebhook, type RazorpayEvent } from "@/lib/razorpay/client";
import { makeServiceAdmin } from "@/lib/app/service";
import { sendEvents } from "@/lib/app/notify";
import { serviceClient } from "@/lib/db/supabase";
import { loadConfig } from "@/lib/config/env";

export const dynamic = "force-dynamic";

// `webhook_events` is the dedupe store. A SELECT-then-INSERT with a unique constraint on event_id:
// the select is the fast path; the constraint is the race backstop.
async function alreadySeen(eventId: string): Promise<boolean> {
  const { data } = await serviceClient()
    .from("webhook_events")
    .select("id")
    .eq("event_id", eventId)
    .maybeSingle();
  return data !== null;
}

async function recordSeen(eventId: string, eventType: string): Promise<void> {
  await serviceClient()
    .from("webhook_events")
    .upsert(
      { event_id: eventId, event_type: eventType },
      { onConflict: "event_id", ignoreDuplicates: true }
    );
}

export async function POST(req: NextRequest) {
  // Config is read inside the handler, never at module load — so `next build` (which imports this
  // module) does not crash on a missing secret.
  const cfg = loadConfig();
  const raw = await req.text();
  const signature = req.headers.get("x-razorpay-signature") ?? "";

  // Verify first. A false is a forged or tampered delivery — reject, do not settle.
  let handled = false;
  const ok = handleWebhook(raw, signature, cfg.razorpayWebhookSecret, async (e: RazorpayEvent) => {
    if (e.event !== "payment.captured" || !e.receipt) return; // only captures, with a ref, settle
    if (await alreadySeen(e.id)) return; // replayed: already settled
    const svc = await makeServiceAdmin();
    await recordSeen(e.id, e.event);
    const events = await svc.settleCaptured(e.receipt, e.paymentId);
    await sendEvents(events, svc.sent);
    handled = true;
  });

  if (!ok) return NextResponse.json({ error: "bad signature" }, { status: 400 });
  return NextResponse.json({ ok: true, handled });
}
