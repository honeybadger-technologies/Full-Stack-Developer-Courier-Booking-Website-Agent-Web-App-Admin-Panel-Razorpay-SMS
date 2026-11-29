// The service layer: the end-to-end flows, composed from the pure units. Each operation
// returns the events it produced so the caller (a server action or a worker) can dispatch
// notifications and persist them — the service never touches the network itself. This is what
// the three acceptance-criteria flows run through: book+pay, pickup+reconcile, ship+deliver.

import { quote } from "../pricing/quote";
import type { RateTable } from "../pricing/rates";
import { move, canRecordPickup } from "../status/machine";
import { reconcile, movementPaise } from "../recalc/reconcile";
import { planNotifications, type NotifyEvent, type NotifyContext } from "../notify/plan";
import type {
  Customer,
  EmittedEvent,
  Order,
  Parcel,
  ParcelInput,
  Payment,
  Pickup,
  Repo
} from "./model";
import type { Paise } from "../money/money";

export interface ServiceConfig {
  rateTable: RateTable;
  trackHost: string; // where the branded tracker lives
  balanceHost: string; // where the Razorpay payment link lives
  gstRateBps: number; // GST on the service charge, basis points
  brand: string; // the name the customer sees; the carrier/agency never do
}

export class DomainService {
  // The idempotency store the caller uses to dispatch the events this service emits. Exposed so
  // the webhook/route can fan out through the same SentLog the service's persistence uses.
  get sent(): Repo["sent"] {
    return this.repo.sent;
  }

  constructor(
    private readonly repo: Repo,
    private readonly cfg: ServiceConfig
  ) {}

  // ---- Customer: book a batch of parcels for a pickup -----------------------------

  // Quote every parcel and create the order in `quoted` state. Each parcel is priced on the
  // SAME table, so the later recalculation is consistent.
  async book(
    customer: Customer,
    inputs: ParcelInput[],
    pickup: Pickup
  ): Promise<{ order: Order; events: EmittedEvent[] }> {
    if (inputs.length === 0) throw new Error("no parcels to book");
    const order: Omit<Order, "id" | "ref" | "createdAt"> = {
      customerId: customer.id,
      customer,
      pickup,
      status: "quoted",
      // orderId/ref are placeholders here; they are filled from the created order below.
      parcels: inputs.map((inp, i) => this.newParcel("", inp, i))
    };
    const created = await this.repo.createOrder(order);
    // Now that the real id and ref exist, point each parcel at them and give it a stable ref.
    created.parcels = created.parcels.map((p, i) => ({
      ...p,
      ref: `${created.ref}-P${i + 1}`,
      orderId: created.id
    }));
    await this.repo.saveOrder(created);
    return { order: created, events: [] };
  }

  private newParcel(orderId: string, inp: ParcelInput, i: number): Parcel {
    const q = quote({ countryCode: inp.destinationCountry, weightKg: inp.declaredWeightKg }, this.cfg.rateTable);
    return {
      id: `parc_${orderId || "new"}_${i + 1}`,
      ref: "",
      orderId,
      receiver: inp.receiver,
      destinationCountry: inp.destinationCountry,
      declaredWeightKg: inp.declaredWeightKg,
      contents: inp.contents,
      customsValuePaise: inp.customsValuePaise,
      status: "quoted",
      quote: { basePaise: q.basePaise, marginPaise: q.marginPaise, totalPaise: q.totalPaise }
    };
  }

  // The customer's initial charge is the sum of all parcel quotes plus GST on the service
  // charge (the margin is the service; base postage is the carrier's pass-through).
  async initialCharge(order: Order): Promise<Paise> {
    const subtotal = order.parcels.reduce((s, p) => s + p.quote.totalPaise, 0);
    const gst = Math.round((subtotal * this.cfg.gstRateBps) / 10_000);
    return subtotal + gst;
  }

  // Create the pending initial payment. The gateway webhook then settles it.
  async openInitialPayment(order: Order): Promise<Payment> {
    const payment: Payment = {
      id: `pay_${order.id}`,
      orderId: order.id,
      amountPaise: await this.initialCharge(order),
      status: "pending",
      source: "online",
      kind: "initial"
    };
    return this.repo.addPayment(payment);
  }

  // The webhook calls this: settle the initial payment and move the order to `paid`.
  async onInitialPaid(orderRef: string, gatewayPaymentId: string): Promise<EmittedEvent[]> {
    const order = await this.mustGet(orderRef);
    const paid = await this.repo.markPaymentPaid(order.id, "initial", gatewayPaymentId);
    if (!paid) throw new Error(`no pending initial payment for ${orderRef}`);
    order.status = move(order.status, "paid");
    await this.repo.saveOrder(order);
    return [this.emit("booked", order, {})];
  }

  // ---- Customer: pickup scheduling --------------------------------------------------

  async schedulePickup(orderRef: string, pickup: Pickup): Promise<EmittedEvent[]> {
    const order = await this.mustGet(orderRef);
    order.status = move(order.status, "scheduled");
    order.pickup = pickup;
    order.parcels.forEach((p) => (p.status = "scheduled"));
    await this.repo.saveOrder(order);
    return [this.emit("pickup_scheduled", order, { pickupAt: pickup.scheduledFor, agentName: pickup.agentName })];
  }

  // ---- Agent: record the pickup, weigh, and reconcile -------------------------------

  // The agent scans the sticker (→ order), records actual weight + photo, and we reconcile.
  // A heavier parcel opens a balance charge; a lighter one a credit or refund.
  async recordPickup(
    orderRef: string,
    actualWeightKgByParcelId: Record<string, number>,
    photoUrlByParcelId: Record<string, string>,
    agent: { id: string; name: string }
  ): Promise<{ order: Order; events: EmittedEvent[]; balances: Payment[] }> {
    const order = await this.mustGet(orderRef);
    if (!canRecordPickup(order.status)) {
      throw new Error(`cannot record pickup in status ${order.status}`);
    }
    const events: EmittedEvent[] = [];
    const balances: Payment[] = [];

    for (const p of order.parcels) {
      const actual = actualWeightKgByParcelId[p.id];
      if (actual === undefined) continue;
      p.actualWeightKg = actual;
      p.photoUrl = photoUrlByParcelId[p.id];
      p.status = move(p.status, "picked_up");

      const declaredQ = p.quote;
      const actualQ = quote({ countryCode: p.destinationCountry, weightKg: actual }, this.cfg.rateTable);
      const decision = reconcile({ totalPaise: declaredQ.totalPaise }, { totalPaise: actualQ.totalPaise });
      p.balance = decision;
      await this.repo.saveParcel(p);

      events.push(this.emit("picked_up", order, {}));
      const balance = await this.settleRecalc(order, p, decision);
      if (balance) balances.push(balance);
    }
    return { order, events, balances };
  }

  // Turn a reconciliation into a payment. A charge is a pending balance the customer pays via
  // an SMS link; a credit/refund is a pending payment we settle. Both are recorded here so the
  // ledger is the single source of truth for what money moves.
  private async settleRecalc(order: Order, parcel: Parcel, decision: ReturnType<typeof reconcile>): Promise<Payment | undefined> {
    const movement = movementPaise(decision);
    if (movement === 0) return undefined;
    // Amount is a positive magnitude; `kind` carries the direction (balance = we are owed,
    // credit/refund = we owe the customer).
    const kind: Payment["kind"] = decision.kind === "charge" ? "balance" : "credit";
    const payment: Payment = {
      id: `pay_${order.id}_${kind}_${parcel.id}`,
      orderId: order.id,
      parcelId: parcel.id,
      amountPaise: Math.abs(movement),
      status: "pending",
      source: "balance",
      kind
    };
    return this.repo.addPayment(payment);
  }

  // The customer pays the balance via the SMS link; the webhook settles it.
  async onBalancePaid(paymentId: string, gatewayPaymentId: string): Promise<EmittedEvent[]> {
    const order = await this.repo.orderForPayment(paymentId);
    if (!order) throw new Error(`no order for payment ${paymentId}`);
    const paid = await this.repo.markPaymentPaid(order.id, "balance", gatewayPaymentId);
    if (!paid) throw new Error(`no pending balance for ${paymentId}`);
    return [];
  }

  // The single webhook settlement path. The gateway event carries our order reference (the receipt
  // we set at order creation), so we settle whichever payment for that order the capture belongs to:
  // a captured initial moves the order to `paid` and emits `booked`; a captured balance just marks
  // the balance paid. Idempotent: a replayed capture finds no pending payment and is a no-op.
  async settleCaptured(orderRef: string, gatewayPaymentId: string): Promise<EmittedEvent[]> {
    const order = await this.mustGet(orderRef);
    const initial = await this.repo.markPaymentPaid(order.id, "initial", gatewayPaymentId);
    if (initial) {
      order.status = move(order.status, "paid");
      await this.repo.saveOrder(order);
      return [this.emit("booked", order, {})];
    }
    const balance = await this.repo.markPaymentPaid(order.id, "balance", gatewayPaymentId);
    if (balance) return [];
    // Nothing pending matches: a replay or an already-settled capture. A no-op, by design.
    return [];
  }

  // ---- Admin: ship and deliver ------------------------------------------------------

  // Admin records the India Post tracking number and the parcels go `shipped`.
  async ship(orderRef: string, indiaPostTrackingNumber: string): Promise<EmittedEvent[]> {
    const order = await this.mustGet(orderRef);
    for (const p of order.parcels) {
      p.indiaPostTrackingNumber = indiaPostTrackingNumber;
      p.status = move(p.status, "shipped");
    }
    order.status = "shipped";
    await this.repo.saveOrder(order);
    return [this.emit("shipped", order, { trackingUrl: `${this.cfg.trackHost}/track/${order.ref}` })];
  }

  // The agent marks the parcel handed to the post office: picked_up -> at_office.
  async handToOffice(orderRef: string): Promise<EmittedEvent[]> {
    const order = await this.mustGet(orderRef);
    for (const p of order.parcels) p.status = move(p.status, "at_office");
    order.status = "at_office";
    await this.repo.saveOrder(order);
    return [];
  }

  // Admin advances a shipped parcel to delivered (manual, per the spec).
  async deliver(orderRef: string): Promise<EmittedEvent[]> {
    const order = await this.mustGet(orderRef);
    for (const p of order.parcels) {
      if (p.status === "shipped") p.status = "in_transit";
      if (p.status === "in_transit") p.status = move(p.status, "delivered");
    }
    order.status = "delivered";
    await this.repo.saveOrder(order);
    return [this.emit("delivered", order, {})];
  }

  // Record a manual (bank/cash) payment for an order; these reconcile against a statement,
  // not the gateway.
  async recordManualPayment(orderRef: string, source: "bank" | "cash", amountPaise: Paise): Promise<Payment> {
    const order = await this.mustGet(orderRef);
    const payment: Payment = {
      id: `pay_${order.id}_manual_${Math.random().toString(36).slice(2, 8)}`,
      orderId: order.id,
      amountPaise,
      status: "paid",
      source,
      kind: "initial"
    };
    return this.repo.addPayment(payment);
  }

  // ---- internal ---------------------------------------------------------------------

  private async mustGet(refOrId: string): Promise<Order> {
    const o = await this.repo.getOrder(refOrId);
    if (!o) throw new Error(`order not found: ${refOrId}`);
    return o;
  }

  private emit(event: NotifyEvent, order: Order, extra: { pickupAt?: string; agentName?: string; trackingUrl?: string }): EmittedEvent {
    const parcel = order.parcels[0];
    const ctx: NotifyContext = {
      parcelId: parcel?.id ?? order.id,
      orderRef: order.ref,
      customer: order.customer,
      brand: this.cfg.brand,
      trackingUrl: extra.trackingUrl,
      pickupAt: extra.pickupAt,
      agentName: extra.agentName
    };
    return { event, plans: planNotifications(event, ctx), ctx };
  }
}

// A balance's Razorpay link, derived here so the SMS and the UI agree on one URL.
export function payUrl(host: string, paymentId: string): string {
  return `${host.replace(/\/$/, "")}/pay/${paymentId}`;
}

export function balanceUrl(cfg: ServiceConfig, paymentId: string): string {
  return payUrl(cfg.balanceHost, paymentId);
}
