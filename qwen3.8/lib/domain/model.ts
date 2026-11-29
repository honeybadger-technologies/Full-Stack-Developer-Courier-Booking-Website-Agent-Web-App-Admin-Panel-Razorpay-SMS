// The domain model and a repository abstraction. The service layer (service.ts) composes the
// pure units (pricing, status, recalc, notify) over a Repo; tests use an in-memory Repo so the
// end-to-end flows run with no database. The Supabase-backed Repo in lib/db implements the
// same interface, so the UI and the tests exercise the same operations.

import type { Paise } from "../money/money";
import type { RateTable } from "../pricing/rates";
import type { ParcelStatus } from "../status/machine";
import {
  planNotifications,
  type DispatchPlan,
  type NotifyEvent,
  type NotifyContext
} from "../notify/plan";
import type { SentLog } from "../notify/notifier";
import type { Reconciliation, Disposition } from "../recalc/reconcile";

export type Role = "customer" | "agent" | "admin";

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email: string;
}

// A receiver is a person the parcel goes to; it is not necessarily the customer (e.g. a gift).
export interface Receiver {
  name: string;
  phone: string;
  email?: string;
  address: string;
}

export interface ParcelInput {
  receiver: Receiver;
  destinationCountry: string;
  declaredWeightKg: number;
  contents: string;
  customsValuePaise?: Paise;
  reference?: string;
}

export interface Pickup {
  id: string;
  scheduledFor: string; // ISO
  address: string;
  agentId: string;
  agentName: string;
}

export type PaymentKind = "initial" | "balance" | "refund" | "credit";
export type PaymentSource = "online" | "balance" | "bank" | "cash";

export interface Payment {
  id: string;
  orderId: string;
  parcelId?: string;
  amountPaise: Paise;
  status: "pending" | "paid" | "refunded";
  source: PaymentSource;
  kind: PaymentKind;
  gatewayPaymentId?: string; // the Razorpay id, when an online capture is known
}

export interface Parcel {
  id: string;
  ref: string;
  orderId: string;
  receiver: Receiver;
  destinationCountry: string;
  declaredWeightKg: number;
  actualWeightKg?: number;
  photoUrl?: string;
  contents: string;
  customsValuePaise?: Paise;
  status: ParcelStatus;
  indiaPostTrackingNumber?: string;
  quote: { basePaise: Paise; marginPaise: Paise; totalPaise: Paise };
  balance?: Reconciliation; // set once actual weight is known
}

export interface Order {
  id: string;
  ref: string; // the short, customer-facing reference (also in the QR)
  customerId: string;
  customer: Customer;
  parcels: Parcel[];
  pickup?: Pickup;
  status: ParcelStatus; // the order's own status mirrors its parcels' furthest point
  createdAt: string;
}

// What an operation emits so the caller (UI / worker) can fan out notifications and persist them.
// The `ctx` is the exact NotifyContext the plans were built from, so the caller dispatches with no
// re-derivation (re-deriving from a plan body would be lossy — the brand, tracking URL and amount
// are baked into the body, not recoverable).
export interface EmittedEvent {
  event: NotifyEvent;
  plans: DispatchPlan[];
  ctx: NotifyContext;
}

// The narrow store the service needs. Backed by Postgres in production, in-memory in tests.
export interface Repo {
  createOrder(o: Omit<Order, "id" | "ref" | "createdAt">): Promise<Order>;
  getOrder(refOrId: string): Promise<Order | undefined>;
  orderForPayment(paymentId: string): Promise<Order | undefined>;
  saveParcel(p: Parcel): Promise<void>;
  saveOrder(o: Order): Promise<void>;
  addPayment(p: Payment): Promise<Payment>;
  markPaymentPaid(orderId: string, kind: PaymentKind, gatewayPaymentId?: string): Promise<Payment | undefined>;
  listPayments(orderId: string): Promise<Payment[]>;
  sent: SentLog; // the idempotency store for notifications
}

// A throwaway in-memory Repo for tests and `mock` mode.
export class MemoryRepo implements Repo {
  orders = new Map<string, Order>();
  payments = new Map<string, Payment>();
  private seq = 0;
  sent: SentLog;

  constructor(sent: SentLog) {
    this.sent = sent;
  }

  private next(prefix: string): string {
    this.seq += 1;
    return `${prefix}${String(this.seq).padStart(4, "0")}`;
  }

  async createOrder(o: Omit<Order, "id" | "ref" | "createdAt">): Promise<Order> {
    const id = this.next("ord_");
    const ref = `BR-${this.seq}`;
    const order: Order = { ...o, id, ref, createdAt: new Date().toISOString() };
    this.orders.set(id, order);
    this.orders.set(ref, order);
    return order;
  }

  async getOrder(refOrId: string): Promise<Order | undefined> {
    return this.orders.get(refOrId);
  }

  async orderForPayment(paymentId: string): Promise<Order | undefined> {
    const payment = this.payments.get(paymentId);
    if (!payment) return undefined;
    return this.orders.get(payment.orderId);
  }

  async saveParcel(p: Parcel): Promise<void> {
    const order = this.orders.get(p.orderId);
    if (!order) throw new Error(`unknown order ${p.orderId}`);
    const i = order.parcels.findIndex((x) => x.id === p.id);
    if (i === -1) throw new Error(`unknown parcel ${p.id}`);
    order.parcels[i] = p;
  }

  async saveOrder(o: Order): Promise<void> {
    this.orders.set(o.id, o);
    this.orders.set(o.ref, o);
  }

  async addPayment(p: Payment): Promise<Payment> {
    this.payments.set(p.id, p);
    return p;
  }

  async markPaymentPaid(orderId: string, kind: PaymentKind, gatewayPaymentId?: string): Promise<Payment | undefined> {
    // Find the matching pending payment of this kind for the order.
    const pending = [...this.payments.values()].find(
      (p) => p.orderId === orderId && p.kind === kind && p.status === "pending"
    );
    if (!pending) return undefined;
    pending.status = "paid";
    if (gatewayPaymentId) pending.gatewayPaymentId = gatewayPaymentId;
    return pending;
  }

  async listPayments(orderId: string): Promise<Payment[]> {
    return [...this.payments.values()].filter((p) => p.orderId === orderId);
  }
}

// Helpers shared by the service and the tests.
export function newParcelId(): string {
  return `parc_${Math.random().toString(36).slice(2, 10)}`;
}

export function emit(event: NotifyEvent, ctx: NotifyContext): EmittedEvent {
  return { event, plans: planNotifications(event, ctx), ctx };
}

export type { Disposition };
