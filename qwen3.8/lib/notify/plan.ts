// The notification plan is a pure decision: given a lifecycle event, what gets sent, to whom,
// from which DLT template, with which variables. The *sending* lives in the notifier adapter
// (MSG91 for SMS, SMTP/email for email); this file never touches the network, so it is
// fully testable and so the "did we send the right thing" question is answered without a
// phone in the test.

import type { Paise } from "../money/money";
import { fmt } from "../money/money";

export type NotifyEvent =
  | "booked" // order confirmed and paid (or scheduled)
  | "pickup_scheduled" // agent + slot assigned
  | "picked_up" // agent collected the parcel
  | "shipped" // handed to India Post; tracking available
  | "delivered" // terminal
  | "balance_due" // actual weight higher than declared; customer must pay a balance
  | "refund" // money returned to the customer
  | "credit_issued"; // a credit line opened for a future booking

export interface NotifyContext {
  parcelId: string;
  orderRef: string; // the short, customer-facing reference
  customer: { phone: string; email: string };
  brand: string;
  // Context the specific events need; absent on the others.
  trackingUrl?: string;
  pickupAt?: string; // ISO
  agentName?: string;
  amountPaise?: Paise; // for balance_due / refund / credit
  balanceUrl?: string; // the Razorpay payment link, for balance_due
}

export interface DispatchPlan {
  event: NotifyEvent;
  channel: "sms" | "email";
  dedupeKey: string; // one send per (parcel, event, channel); a replay is a no-op
  templateKey: string; // DLT-approved template id (or "" for free-form transactional email)
  to: string; // phone for sms, address for email
  subject?: string; // email only
  body: string; // human-readable; the adapter sends this
}

// One key per (parcel, event, channel). This is the idempotency contract: the notifier
// refuses to send a key it has already recorded.
export function dedupeKey(parcelId: string, event: NotifyEvent, channel: "sms" | "email"): string {
  return `${parcelId}:${event}:${channel}`;
}

function smsLine(event: NotifyEvent, ctx: NotifyContext, body: string): DispatchPlan {
  return {
    event,
    channel: "sms",
    dedupeKey: dedupeKey(ctx.parcelId, event, "sms"),
    templateKey: "0", // DLT transactional template; override per-template in config
    to: ctx.customer.phone,
    body
  };
}

function emailLine(event: NotifyEvent, ctx: NotifyContext, subject: string, body: string): DispatchPlan {
  return {
    event,
    channel: "email",
    dedupeKey: dedupeKey(ctx.parcelId, event, "email"),
    templateKey: "",
    to: ctx.customer.email,
    subject,
    body
  };
}

// The plan per event. A couple of events are SMS-only (time-sensitive, short) and a couple
// carry a tracking link; balance_due carries the payment link.
export function planNotifications(event: NotifyEvent, ctx: NotifyContext): DispatchPlan[] {
  const ref = ctx.orderRef;
  switch (event) {
    case "booked":
      return [
        smsLine(event, ctx, `${ctx.brand}: Your parcel ${ref} is booked. Payment received. We will collect it soon.`),
        emailLine(event, ctx, `${ctx.brand}: Parcel ${ref} confirmed`, `Your parcel ${ref} is booked and payment is received. Track it at any time.`)
      ];
    case "pickup_scheduled":
      return [
        smsLine(
          event,
          ctx,
          `${ctx.brand}: Pickup for ${ref} scheduled ${ctx.pickupAt ?? ""} by ${ctx.agentName ?? "an agent"}.`
        )
      ];
    case "picked_up":
      return [
        smsLine(event, ctx, `${ctx.brand}: ${ref} has been picked up and is with the post office.`)
      ];
    case "shipped":
      return [
        smsLine(event, ctx, `${ctx.brand}: ${ref} is on its way. Track: ${ctx.trackingUrl ?? ""}`),
        emailLine(event, ctx, `${ctx.brand}: ${ref} shipped`, `Your parcel ${ref} is on its way. Track: ${ctx.trackingUrl ?? ""}`)
      ];
    case "delivered":
      return [
        smsLine(event, ctx, `${ctx.brand}: ${ref} has been delivered. Thank you.`),
        emailLine(event, ctx, `${ctx.brand}: ${ref} delivered`, `Your parcel ${ref} was delivered.`)
      ];
    case "balance_due":
      return [
        smsLine(
          event,
          ctx,
          `${ctx.brand}: ${ref} weighs more than declared. Balance ${fmt(ctx.amountPaise ?? 0)} due. Pay: ${ctx.balanceUrl ?? ""}`
        )
      ];
    case "refund":
      return [
        emailLine(event, ctx, `${ctx.brand}: ${ref} refund issued`, `A refund of ${fmt(ctx.amountPaise ?? 0)} has been issued for ${ref}.`)
      ];
    case "credit_issued":
      return [
        emailLine(event, ctx, `${ctx.brand}: ${ref} credit issued`, `A credit of ${fmt(ctx.amountPaise ?? 0)} is available on your account for ${ref}.`)
      ];
  }
}

// Guard against a future event added without a plan: an unhandled event is a missing
// notification, not a silent drop.
export function hasPlan(event: NotifyEvent): boolean {
  return planNotifications(event, {
    parcelId: "x",
    orderRef: "X",
    customer: { phone: "+910000000000", email: "a@b.c" },
    brand: "B"
  }).length > 0;
}
