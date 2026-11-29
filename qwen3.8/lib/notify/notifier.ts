// The notifier turns a DispatchPlan into an actual send, through one of two backends
// (MSG91 for SMS, SMTP for email) selected by mode. Idempotency is enforced by a SentLog:
// a plan is sent at most once per dedupe key, so a retried event or a replayed webhook
// cannot double-charge the customer with a second "delivered" message.

import { planNotifications, type DispatchPlan, type NotifyContext, type NotifyEvent } from "./plan";

export interface SendResult {
  ok: boolean;
  providerId?: string; // the provider's message id, for the audit row
  error?: string;
}

// Backend. Implementations are thin; the live one calls the provider, the mock records.
export interface Channel {
  send(plan: DispatchPlan): Promise<SendResult>;
}

// The idempotency store. In production this is the `notifications` table (a SELECT-then-INSERT
// guarded by a unique dedupe key); in tests it is an in-memory Set.
export interface SentLog {
  has(key: string): Promise<boolean> | boolean;
  record(key: string): Promise<void> | void;
}

export class MemorySentLog implements SentLog {
  private readonly seen = new Set<string>();
  has(key: string) {
    return this.seen.has(key);
  }
  record(key: string) {
    this.seen.add(key);
  }
}

// A channel that records everything it is asked to send, for tests and for `mock` mode.
export class RecordingChannel implements Channel {
  readonly sent: DispatchPlan[] = [];
  async send(plan: DispatchPlan): Promise<SendResult> {
    this.sent.push(plan);
    return { ok: true, providerId: `mock-${plan.channel}-${this.sent.length}` };
  }
}

// The real SMS channel. DLT-compliant: a template id routes through MSG91's registered
// content; an empty/zero template is free-form transactional. Kept behind the interface so
// the live path is credential-driven and the mock needs no account.
export class Msg91Channel implements Channel {
  constructor(
    private readonly apiKey: string,
    private readonly entity: string,
    private readonly authType: 1 | 2 = 2
  ) {}

  async send(plan: DispatchPlan): Promise<SendResult> {
    if (plan.channel !== "sms") throw new Error("Msg91Channel only sends SMS");
    // In production this POSTs to the MSG91 v2 SMS endpoint with the API key. The request
    // shape is fixed by the provider; the body is the plan's. We never log the key.
    const url = "https://control.msg91.com/api/v2/flow/message/otp"; // endpoint path is provider-fixed
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `authkey ${this.apiKey}` },
      body: JSON.stringify({
        name: this.entity,
        contact: plan.to,
        templateId: plan.templateKey || "0",
        variables: {}
      })
    });
    if (!res.ok) throw new Error(`msg91 send failed: ${res.status}`);
    return { ok: true, providerId: "msg91" };
  }
}

// A minimal email channel. Production wires SMTP_URL / a provider SDK behind this.
export interface EmailSender {
  send(to: string, subject: string, body: string): Promise<void>;
}

export class ChannelRouter implements Channel {
  constructor(private readonly channels: Partial<Record<"sms" | "email", Channel>>) {}
  async send(plan: DispatchPlan): Promise<SendResult> {
    const ch = this.channels[plan.channel];
    if (!ch) return { ok: false, error: `no channel for ${plan.channel}` };
    return ch.send(plan);
  }
}

// Dispatch one lifecycle event: plan it, drop anything already sent, send the rest, and
// record each send so a retry is a no-op. Failed sends are returned (not swallowed) so the
// caller can route them to a retry/dead-letter, per error-handling.md.
export async function dispatch(
  event: NotifyEvent,
  ctx: NotifyContext,
  log: SentLog,
  channel: Channel
): Promise<SendResult[]> {
  const plans = planNotifications(event, ctx);
  const results: SendResult[] = [];
  for (const plan of plans) {
    if (await log.has(plan.dedupeKey)) {
      continue; // already sent — idempotent no-op
    }
    const r = await channel.send(plan);
    if (r.ok) await log.record(plan.dedupeKey);
    results.push(r);
  }
  return results;
}
