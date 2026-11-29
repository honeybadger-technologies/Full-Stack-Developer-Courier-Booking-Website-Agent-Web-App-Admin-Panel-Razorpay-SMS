// Selects the notification channels from config. `mock` records everything (no provider account);
// `live`/`test` send through MSG91 (SMS, DLT-compliant) and nodemailer (email). The notifier only
// holds a Channel, so the product never branches on the mode. Idempotency (the SentLog) is the
// Repo's job — SupabaseRepo.sent is the notifications table in live mode — so this adapter does
// not own it.

import "server-only";
import type { AppConfig } from "../config/env";
import {
  ChannelRouter,
  Msg91Channel,
  RecordingChannel,
  type Channel,
  type SendResult
} from "./notifier";
import type { DispatchPlan } from "./plan";

// Email over an SMTP relay (SMTP_URL). The live send is a thin nodemailer call behind the Channel
// interface; nothing here is product logic.
class SmtpChannel implements Channel {
  constructor(private readonly smtpUrl: string, private readonly from: string) {}

  async send(plan: DispatchPlan): Promise<SendResult> {
    if (plan.channel !== "email") throw new Error("SmtpChannel only sends email");
    const nodemailer = (await import("nodemailer")).default;
    const transport = nodemailer.createTransport(this.smtpUrl);
    try {
      const info = await transport.sendMail({
        from: this.from,
        to: plan.to,
        subject: plan.subject,
        text: plan.body
      });
      return { ok: true, providerId: info.messageId };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : "smtp send failed" };
    }
  }
}

// Memoize the router per process so the in-mock recording channel accumulates across calls.
let router: Channel | undefined;

export function notifyChannel(cfg: AppConfig): Channel {
  if (router) return router;
  if (cfg.notifyMode === "mock") {
    router = new ChannelRouter({ sms: new RecordingChannel(), email: new RecordingChannel() });
  } else {
    router = new ChannelRouter({
      sms: new Msg91Channel(cfg.msg91ApiKey, cfg.msg91Entity),
      email: new SmtpChannel(cfg.smtpUrl, cfg.emailFrom)
    });
  }
  return router;
}
