import { formatINR } from "./format";

export const NOTIFY_EVENTS = ["booked", "picked_up", "shipped", "delivered", "balance_due"] as const;
export type NotifyEvent = (typeof NOTIFY_EVENTS)[number];

export type MessageContext = {
  brand: string;
  customerName: string;
  orderCode: string;
  countryName: string;
  trackUrl: string;
  trackingNumber?: string | null;
  amountPaise?: number;
  paymentUrl?: string;
};

export type Message = { subject: string; text: string; smsVars: Record<string, string> };

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function buildMessage(event: NotifyEvent, c: MessageContext): Message {
  const amount = c.amountPaise !== undefined ? formatINR(c.amountPaise) : "";
  const base = { order: c.orderCode, brand: c.brand, link: c.trackUrl };
  switch (event) {
    case "booked":
      return {
        subject: `Booking confirmed: ${c.orderCode}`,
        text: `Hi ${c.customerName}, your parcel to ${c.countryName} is booked (order ${c.orderCode}). We will pick it up on the scheduled date. Track it at ${c.trackUrl}`,
        smsVars: base,
      };
    case "picked_up":
      return {
        subject: `Parcel picked up: ${c.orderCode}`,
        text: `Hi ${c.customerName}, we have picked up your parcel ${c.orderCode}. Track it at ${c.trackUrl}`,
        smsVars: base,
      };
    case "shipped":
      return {
        subject: `Parcel shipped: ${c.orderCode}`,
        text: `Hi ${c.customerName}, your parcel ${c.orderCode} is on its way to ${c.countryName}. Tracking number: ${c.trackingNumber ?? ""}. Track it at ${c.trackUrl}`,
        smsVars: { ...base, tracking: c.trackingNumber ?? "" },
      };
    case "delivered":
      return {
        subject: `Parcel delivered: ${c.orderCode}`,
        text: `Hi ${c.customerName}, your parcel ${c.orderCode} has been delivered. Thank you for shipping with ${c.brand}.`,
        smsVars: base,
      };
    case "balance_due":
      return {
        subject: `Payment due for ${c.orderCode}`,
        text: `Hi ${c.customerName}, your parcel ${c.orderCode} weighed more than declared. Please pay the balance of ${amount} at ${c.paymentUrl ?? c.trackUrl}`,
        smsVars: { ...base, amount, link: c.paymentUrl ?? c.trackUrl },
      };
  }
}

export function messageHtml(brand: string, m: Message): string {
  const body = escapeHtml(m.text).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>');
  return `<!doctype html><html><body style="font-family:Arial,sans-serif;background:#f4f6f8;padding:24px">
<div style="max-width:560px;margin:auto;background:#fff;border-radius:8px;padding:24px">
<h2 style="margin-top:0;color:#0f4c81">${escapeHtml(brand)}</h2>
<p style="font-size:15px;line-height:1.5;color:#222">${body}</p>
<p style="font-size:12px;color:#888">This is an automated message about your shipment.</p>
</div></body></html>`;
}
