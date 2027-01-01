import { createHmac, timingSafeEqual } from "node:crypto";

const API = "https://api.razorpay.com/v1";

export class RazorpayError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export type RazorpayCredentials = { keyId: string; keySecret: string };

function safeEqualHex(expected: string, actual: string): boolean {
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(actual, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Checkout handler response: HMAC-SHA256(order_id|payment_id, key_secret). */
export function verifyCheckoutSignature(
  orderId: string,
  paymentId: string,
  signature: string,
  keySecret: string,
): boolean {
  const expected = createHmac("sha256", keySecret).update(`${orderId}|${paymentId}`).digest("hex");
  return safeEqualHex(expected, signature);
}

/** Webhook X-Razorpay-Signature: HMAC-SHA256 of the raw body with the webhook secret. */
export function verifyWebhookSignature(rawBody: string, signature: string, secret: string): boolean {
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  return safeEqualHex(expected, signature);
}

async function call<T>(
  creds: RazorpayCredentials,
  method: "GET" | "POST",
  path: string,
  body?: unknown,
): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      Authorization: `Basic ${Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString("base64")}`,
      "Content-Type": "application/json",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  const json = (await res.json().catch(() => ({}))) as { error?: { description?: string } };
  if (!res.ok) {
    throw new RazorpayError(json.error?.description ?? `Razorpay ${method} ${path} failed`, res.status);
  }
  return json as T;
}

export type RazorpayOrder = { id: string; amount: number; currency: string; status: string };
export type RazorpayPayment = {
  id: string;
  order_id: string | null;
  amount: number;
  status: "created" | "authorized" | "captured" | "refunded" | "failed";
  method: string;
  created_at: number;
  notes?: Record<string, string>;
};
export type RazorpayPaymentLink = { id: string; short_url: string; status: string };
export type RazorpayRefund = { id: string; amount: number; status: string };

export function createOrder(
  creds: RazorpayCredentials,
  amountPaise: number,
  receipt: string,
  notes: Record<string, string>,
) {
  return call<RazorpayOrder>(creds, "POST", "/orders", {
    amount: amountPaise,
    currency: "INR",
    receipt: receipt.slice(0, 40),
    notes,
  });
}

export function fetchOrderPayments(creds: RazorpayCredentials, orderId: string) {
  return call<{ items: RazorpayPayment[] }>(creds, "GET", `/orders/${encodeURIComponent(orderId)}/payments`);
}

export function fetchPayments(creds: RazorpayCredentials, fromUnix: number, toUnix: number, skip = 0) {
  const q = new URLSearchParams({ from: String(fromUnix), to: String(toUnix), count: "100", skip: String(skip) });
  return call<{ items: RazorpayPayment[] }>(creds, "GET", `/payments?${q}`);
}

export function createPaymentLink(
  creds: RazorpayCredentials,
  input: {
    amountPaise: number;
    description: string;
    referenceId: string;
    customer: { name: string; contact: string; email?: string };
    callbackUrl: string;
    notes: Record<string, string>;
  },
) {
  return call<RazorpayPaymentLink>(creds, "POST", "/payment_links", {
    amount: input.amountPaise,
    currency: "INR",
    description: input.description.slice(0, 2048),
    reference_id: input.referenceId.slice(0, 40),
    customer: input.customer,
    notify: { sms: false, email: false },
    reminder_enable: true,
    callback_url: input.callbackUrl,
    callback_method: "get",
    notes: input.notes,
  });
}

export function refundPayment(
  creds: RazorpayCredentials,
  paymentId: string,
  amountPaise: number,
  notes: Record<string, string>,
) {
  return call<RazorpayRefund>(creds, "POST", `/payments/${encodeURIComponent(paymentId)}/refund`, {
    amount: amountPaise,
    speed: "normal",
    notes,
  });
}

export function fetchPaymentLink(creds: RazorpayCredentials, linkId: string) {
  return call<RazorpayPaymentLink & { payments?: { payment_id: string; amount: number; status: string }[] | null }>(
    creds,
    "GET",
    `/payment_links/${encodeURIComponent(linkId)}`,
  );
}

export function cancelPaymentLink(creds: RazorpayCredentials, linkId: string) {
  return call<RazorpayPaymentLink>(creds, "POST", `/payment_links/${encodeURIComponent(linkId)}/cancel`);
}
