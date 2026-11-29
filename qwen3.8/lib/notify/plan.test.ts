import { describe, it, expect } from "vitest";
import { planNotifications, dedupeKey, hasPlan, type NotifyEvent } from "./plan";
import { dispatch, MemorySentLog, RecordingChannel } from "./notifier";
import type { NotifyContext } from "./plan";

const ctx: NotifyContext = {
  parcelId: "p1",
  orderRef: "BR-1001",
  customer: { phone: "+919000000000", email: "cust@example.com" },
  brand: "Brand",
  trackingUrl: "https://brand.example/track/BR-1001",
  pickupAt: "2026-12-01T09:00:00Z",
  agentName: "Ramesh",
  amountPaise: 28200,
  balanceUrl: "https://razorpay/pay/balance-1"
};

describe("notify — plans", () => {
  it("books send SMS + email with the order reference", () => {
    const plans = planNotifications("booked", ctx);
    expect(plans).toHaveLength(2);
    expect(plans.map((p) => p.channel).sort()).toEqual(["email", "sms"]);
    expect(plans.every((p) => p.body.includes("BR-1001"))).toBe(true);
  });

  it("shipped carries the tracking link on both channels", () => {
    const plans = planNotifications("shipped", ctx);
    expect(plans.every((p) => p.body.includes("https://brand.example/track/BR-1001"))).toBe(true);
  });

  it("balance_due carries the payment link and the amount", () => {
    const plan = planNotifications("balance_due", ctx)[0]!;
    expect(plan.channel).toBe("sms");
    expect(plan.body).toContain("https://razorpay/pay/balance-1");
    expect(plan.body).toContain("282.00");
  });

  it("every known event has at least one plan (guard against silent drop)", () => {
    const events: NotifyEvent[] = [
      "booked",
      "pickup_scheduled",
      "picked_up",
      "shipped",
      "delivered",
      "balance_due",
      "refund",
      "credit_issued"
    ];
    for (const e of events) expect(hasPlan(e), e).toBe(true);
  });

  it("dedupe keys are stable and per (parcel,event,channel)", () => {
    expect(dedupeKey("p1", "shipped", "sms")).toBe("p1:shipped:sms");
    expect(dedupeKey("p1", "shipped", "email")).not.toBe(dedupeKey("p1", "shipped", "sms"));
  });
});

describe("notify — idempotent dispatch", () => {
  it("sends each plan once and a retry is a no-op", async () => {
    const log = new MemorySentLog();
    const channel = new RecordingChannel();

    const first = await dispatch("booked", ctx, log, channel);
    expect(first).toHaveLength(2);
    expect(channel.sent).toHaveLength(2);

    // Replay the same event: nothing new goes out.
    const second = await dispatch("booked", ctx, log, channel);
    expect(second).toHaveLength(0);
    expect(channel.sent).toHaveLength(2);
  });

  it("a failed send is not recorded, so a later retry can recover", async () => {
    const log = new MemorySentLog();
    const failing: any = {
      sent: [] as any[],
      async send(p: any) {
        this.sent.push(p);
        return { ok: false, error: "down" };
      }
    };
    const first = await dispatch("shipped", ctx, log, failing);
    expect(first[0]?.ok).toBe(false);
    // Not recorded — so the next attempt will actually try again.
    const recovering = new RecordingChannel();
    const second = await dispatch("shipped", ctx, log, recovering);
    expect(second[0]?.ok).toBe(true);
  });
});
