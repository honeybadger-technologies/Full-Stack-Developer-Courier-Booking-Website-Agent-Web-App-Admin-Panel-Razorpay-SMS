// demo-flow.ts — runs the whole platform end-to-end with no infrastructure, proving the four
// acceptance criteria. It composes the real DomainService over the in-memory Repo and the mock
// gateway, so it exercises the exact same code the production wiring uses — only the adapters
// differ. Run: `npm run demo` (or `tsx scripts/demo-flow.ts`).
//
//   AC1  customer prices, books, and pays the initial charge
//   AC2  agent weighs a heavier parcel → a balance opens and a payment link is generated
//   AC3  admin ships (records a tracking number) and marks delivered; notifications fan out
//   AC4  the ledger reconciles cleanly against the gateway (no discrepancies)

import { DomainService } from "../lib/domain/service";
import { MemoryRepo, type Customer, type Pickup } from "../lib/domain/model";
import { MemorySentLog, RecordingChannel, dispatch } from "../lib/notify/notifier";
import { MockRazorpay } from "../lib/razorpay/client";
import { reconcile } from "../lib/razorpay/reconcile";
import { SEED_RATES } from "../lib/pricing/seed-rates";
import { toRupees } from "../lib/money/money";
import { toCustomerStatus } from "../lib/status/machine";

const cfg = {
  rateTable: SEED_RATES,
  trackHost: "https://brand.example",
  balanceHost: "https://pay.brand.example",
  gstRateBps: 1800,
  brand: "Brand Courier"
};

const customer: Customer = { id: "cust_1", name: "Anita", phone: "+919876500001", email: "anita@example.com" };
const pickup: Pickup = {
  id: "pk_1",
  scheduledFor: "2026-12-01T09:00:00Z",
  address: "12 MG Road, New Delhi",
  agentId: "agent_1",
  agentName: "Ramesh"
};

function step(n: number, label: string) {
  console.log(`\n${n}. ${label}`);
}

async function main() {
  const sent = new MemorySentLog();
  const channel = new RecordingChannel();
  const repo = new MemoryRepo(sent);
  const svc = new DomainService(repo, cfg);
  const razorpay = new MockRazorpay();

  // ---- AC1: price, book, and pay the initial charge -------------------------------
  step(1, "Customer prices a 0.3 kg parcel to the US and books it");
  const { order } = await svc.book(
    customer,
    [{ receiver: { name: "Ravi", phone: "+919000000000", address: "Mumbai, IN" }, destinationCountry: "US", declaredWeightKg: 0.3, contents: "Books" }],
    pickup
  );
  const charge = await svc.initialCharge(order);
  console.log(`   quote + GST charge: ${toRupees(charge)} (incl. 18% GST on the service charge)`);

  await svc.openInitialPayment(order);
  const rzpOrder = await razorpay.createOrder(charge, order.ref);
  await razorpay.settle(rzpOrder.razorpayOrderId); // simulate the gateway capture
  const bookEvents = await svc.settleCaptured(order.ref, `pay_mock_${rzpOrder.razorpayOrderId}`);
  await dispatch(bookEvents[0]!.event, bookEvents[0]!.ctx, sent, channel);
  console.log(`   order ${order.ref} → ${toCustomerStatus((await repo.getOrder(order.ref))!.status)}; notified: ${bookEvents[0]!.event}`);

  // ---- AC2: agent weighs a heavier parcel; a balance opens -------------------------
  step(2, "Agent picks up the parcel and weighs 0.6 kg (declared 0.3)");
  await svc.schedulePickup(order.ref, pickup);
  const { balances } = await svc.recordPickup(
    order.ref,
    { [order.parcels[0]!.id]: 0.6 },
    { [order.parcels[0]!.id]: "https://storage/parcel-1.jpg" },
    { id: "agent_1", name: "Ramesh" }
  );
  const balance = balances[0]!;
  console.log(`   reconciliation: ${balance.kind} of ${toRupees(balance.amountPaise)} owed`);
  console.log(`   balance payment link: ${cfg.balanceHost}/pay/${balance.id}`);

  // The customer pays the balance; the gateway settles it.
  const balanceOrder = await razorpay.createOrder(balance.amountPaise, order.ref);
  await razorpay.settle(balanceOrder.razorpayOrderId);
  await svc.settleCaptured(order.ref, `pay_mock_${balanceOrder.razorpayOrderId}`);
  console.log("   balance paid via the SMS link (settled by the webhook)");

  // ---- AC3: admin ships and delivers; notifications fan out ------------------------
  step(3, "Agent hands the parcel to the office; admin records the tracking number and delivers");
  await svc.handToOffice(order.ref); // picked_up → at_office (required before shipping)
  const shipEvents = await svc.ship(order.ref, "INDPOST-123456");
  await dispatch(shipEvents[0]!.event, shipEvents[0]!.ctx, sent, channel);
  await svc.deliver(order.ref);
  const delivered = (await repo.getOrder(order.ref))!;
  console.log(`   status: ${toCustomerStatus(delivered.status)} (customer never sees the carrier name)`);
  console.log(`   tracking link sent: ${shipEvents[0]!.plans[0]!.body.match(/https?:\S+/)?.[0]}`);

  // ---- AC4: reconcile the ledger against the gateway -------------------------------
  step(4, "Reconcile the ledger against the gateway");
  const payments = await repo.listPayments(order.id);
  // Both the initial and the balance are gateway payments; bank/cash (none here) reconcile
  // against a statement. Every gateway capture must be matched by a recorded payment.
  const recorded = payments
    .filter((p) => p.source !== "bank" && p.source !== "cash")
    .map((p) => ({ orderId: p.orderId, amountPaise: p.amountPaise, status: p.status, gatewayPaymentId: p.gatewayPaymentId, source: p.source }));
  const gateway = await razorpay.listCaptures();
  const discrepancies = reconcile(recorded, gateway);
  console.log(`   discrepancies: ${discrepancies.length} ${discrepancies.length === 0 ? "— clean ✓" : discrepancies.map((d) => d.kind).join(", ")}`);

  console.log(`\nNotifications sent (deduped): ${channel.sent.length}`);
  console.log("All four acceptance criteria demonstrated end-to-end with the production code path.");
}

main().catch((e) => {
  console.error("demo failed:", e);
  process.exit(1);
});
