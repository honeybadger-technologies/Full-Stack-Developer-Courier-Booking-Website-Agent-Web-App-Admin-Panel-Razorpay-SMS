// The Razorpay seam. Order creation, payment fetch and refund sit behind one interface so the
// whole product runs in `mock` mode with no account, and `live` mode is just swapping the
// implementation and the keys. The webhook handler is the security-critical path and is
// tested directly (signature + idempotency), not only through the HTTP route.

import { verifySignature } from "./signature";
import type { GatewayPayment } from "./reconcile";

export interface RazorpayOrder {
  razorpayOrderId: string;
  amountPaise: number;
  currency: "INR";
}

export interface RazorpayClient {
  createOrder(amountPaise: number, receiptId: string): Promise<RazorpayOrder>;
  fetchPayment(paymentId: string): Promise<GatewayPayment | undefined>;
  refund(paymentId: string, amountPaise: number): Promise<void>;
  // The gateway's captured payments, for reconciliation. The live client lists recent payments; the
  // mock returns what it has settled. Optional so a read-only path need not implement it.
  listCaptures?(): Promise<GatewayPayment[]>;
}

// A captured payment's amount in paise. `receipt` is the order reference we passed to Razorpay at
// creation, so a settled payment can be mapped back to our ledger without a separate lookup. `id` is
// the gateway's event id, the dedupe key for idempotent delivery.
export interface RazorpayEvent {
  id: string; // the gateway event id (idempotency key)
  event: string; // "payment.captured" | "payment.failed" | "payment.refunded"
  paymentId: string;
  amountPaise: number;
  orderId?: string;
  receipt?: string; // our order reference, when the event carries it
  status: "captured" | "failed" | "refunded";
}

// In-memory client for `mock` mode and tests. Records refunds and "captures" orders on demand.
export class MockRazorpay implements RazorpayClient {
  private orders = new Map<string, RazorpayOrder>();
  private payments = new Map<string, GatewayPayment>();
  private seq = 0;
  readonly refunds: { paymentId: string; amountPaise: number }[] = [];

  async createOrder(amountPaise: number, _receiptId: string): Promise<RazorpayOrder> {
    const id = `order_mock_${++this.seq}`;
    const o = { razorpayOrderId: id, amountPaise, currency: "INR" as const };
    this.orders.set(id, o);
    return o;
  }

  // Test hook: pretend a customer completed the checkout for an order.
  async settle(orderId: string): Promise<GatewayPayment> {
    const o = this.orders.get(orderId);
    if (!o) throw new Error(`no order ${orderId}`);
    const g: GatewayPayment = { paymentId: `pay_mock_${o.razorpayOrderId}`, amountPaise: o.amountPaise, status: "captured" };
    this.payments.set(g.paymentId, g);
    return g;
  }

  async fetchPayment(paymentId: string): Promise<GatewayPayment | undefined> {
    return this.payments.get(paymentId);
  }

  async refund(paymentId: string, amountPaise: number): Promise<void> {
    this.refunds.push({ paymentId, amountPaise });
  }

  // For the demo: the captured payments this mock has settled.
  async listCaptures(): Promise<GatewayPayment[]> {
    return [...this.payments.values()];
  }
}

// The real client. The SDK call shapes are fixed by Razorpay; nothing here is product logic.
export class LiveRazorpay implements RazorpayClient {
  constructor(
    private readonly keyId: string,
    private readonly keySecret: string
  ) {}

  // In production: new Razorpay({key_id, key_secret}).orders.create({amount, currency, receipt}).
  async createOrder(amountPaise: number, receiptId: string): Promise<RazorpayOrder> {
    const Razorpay = (await import("razorpay")).default as any;
    const rzp = new Razorpay({ key_id: this.keyId, key_secret: this.keySecret });
    const res = await rzp.orders.create({
      amount: amountPaise,
      currency: "INR",
      receipt: receiptId,
      payment_capture: 1
    });
    return { razorpayOrderId: res.id, amountPaise, currency: "INR" };
  }

  async fetchPayment(paymentId: string): Promise<GatewayPayment | undefined> {
    const Razorpay = (await import("razorpay")).default as any;
    const rzp = new Razorpay({ key_id: this.keyId, key_secret: this.keySecret });
    const p = await rzp.payments.fetch(paymentId);
    return {
      paymentId: p.id,
      amountPaise: p.amount,
      status: p.status === "authorized" ? "authorized" : p.status
    };
  }

  async refund(paymentId: string, amountPaise: number): Promise<void> {
    const Razorpay = (await import("razorpay")).default as any;
    const rzp = new Razorpay({ key_id: this.keyId, key_secret: this.keySecret });
    await rzp.payments.refund(paymentId, amountPaise);
  }

  // Live: list recent payments. Razorpay's `payments.all` is cursor-paginated; this is the first
  // page, enough for a reconciliation sweep.
  async listCaptures(): Promise<GatewayPayment[]> {
    const Razorpay = (await import("razorpay")).default as any;
    const rzp = new Razorpay({ key_id: this.keyId, key_secret: this.keySecret });
    const res = await rzp.payments.all({ limit: 20 });
    const items: any[] = res?.items ?? [];
    return items.map(
      (p: any) => ({
        paymentId: p.id,
        amountPaise: p.amount,
        status: p.status === "authorized" ? "authorized" : p.status
      })
    );
  }
}

// Handle an incoming webhook: verify the signature first (the security boundary), then parse
// and hand the event to the caller, which decides what to do with it. A bad signature returns
// false and the caller should answer 400/401.
export function handleWebhook(
  rawBody: string | Buffer,
  signature: string,
  secret: string,
  onEvent: (e: RazorpayEvent) => void | Promise<void>
): Promise<boolean> | boolean {
  if (!verifySignature(rawBody, signature, secret)) return false;
  let payload: unknown;
  try {
    payload = JSON.parse(typeof rawBody === "string" ? rawBody : rawBody.toString("utf8"));
  } catch {
    return false;
  }
  const p = payload as {
    id?: string;
    event?: string;
    payment_id?: string;
    amount?: number;
    order_id?: string;
    receipt?: string;
    status?: string;
  };
  onEvent({
    id: p.id ?? "",
    event: p.event ?? "unknown",
    paymentId: p.payment_id ?? "",
    amountPaise: p.amount ?? 0,
    orderId: p.order_id,
    receipt: p.receipt,
    status: (p.status as RazorpayEvent["status"]) ?? "captured"
  });
  return true;
}
