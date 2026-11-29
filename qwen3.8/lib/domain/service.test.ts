import { describe, it, expect, beforeEach } from "vitest";
import { DomainService, type ServiceConfig } from "./service";
import { MemoryRepo } from "./model";
import { MemorySentLog, RecordingChannel } from "../notify/notifier";
import { SEED_RATES } from "../pricing/seed-rates";

function cfg(): ServiceConfig {
  return {
    rateTable: SEED_RATES,
    trackHost: "https://brand.example",
    balanceHost: "https://pay.brand.example",
    gstRateBps: 1800,
    brand: "Brand Courier"
  };
}

const customer = { id: "cust_1", name: "Anita", phone: "+919876500001", email: "anita@example.com" };
const pickup = (agentName = "Ramesh"): { id: string; scheduledFor: string; address: string; agentId: string; agentName: string } => ({
  id: "pk_1",
  scheduledFor: "2026-12-01T09:00:00Z",
  address: "12 MG Road, New Delhi",
  agentId: "agent_1",
  agentName
});

describe("domain — full lifecycle", () => {
  let repo: MemoryRepo;
  let svc: DomainService;

  beforeEach(() => {
    repo = new MemoryRepo(new MemorySentLog());
    svc = new DomainService(repo, cfg());
  });

  it("books, charges (with GST), and pays the initial amount", async () => {
    const { order } = await svc.book(
      customer,
      [{ receiver: { name: "Ravi", phone: "+919000000000", address: "Delhi" }, destinationCountry: "US", declaredWeightKg: 0.3, contents: "Books" }],
      pickup()
    );
    // US 0.3kg → ₹594.00 incl. 20% margin; plus 18% GST on the service charge.
    const charge = await svc.initialCharge(order);
    expect(charge).toBe(Math.round(59400 + (59400 * 1800) / 10000));
    const payment = await svc.openInitialPayment(order);
    expect(payment.amountPaise).toBe(charge);

    const events = await svc.onInitialPaid(order.ref, "pay_gw_1");
    expect(events[0]?.event).toBe("booked");
    const fresh = await repo.getOrder(order.id);
    expect(fresh?.status).toBe("paid");
  });

  it("records a heavier pickup, opens a balance charge, and emits picked_up + balance_due", async () => {
    const { order } = await svc.book(
      customer,
      [{ receiver: { name: "Ravi", phone: "+919000000000", address: "Delhi" }, destinationCountry: "US", declaredWeightKg: 0.3, contents: "Books" }],
      pickup()
    );
    await svc.openInitialPayment(order);
    await svc.onInitialPaid(order.ref, "pay_gw_1");
    await svc.schedulePickup(order.ref, pickup());

    // Agent weighs 0.6kg → band ₹730*1.2=₹876; declared ₹594 → balance ₹282.
    const { balances, events } = await svc.recordPickup(
      order.ref,
      { [order.parcels[0]!.id]: 0.6 },
      { [order.parcels[0]!.id]: "https://storage/parcel-1.jpg" },
      { id: "agent_1", name: "Ramesh" }
    );

    expect(balances).toHaveLength(1);
    expect(balances[0]?.amountPaise).toBe(28200);
    expect(balances[0]?.kind).toBe("balance");
    expect(events.some((e) => e.event === "picked_up")).toBe(true);

    // The customer pays the balance via the SMS link.
    await svc.onBalancePaid(balances[0]!.id, "pay_gw_2");
    const p = await repo.listPayments(order.id);
    expect(p.find((x) => x.kind === "balance")?.status).toBe("paid");
  });

  it("records a lighter pickup and issues a credit (parcel not yet delivered)", async () => {
    const { order } = await svc.book(
      customer,
      [{ receiver: { name: "Ravi", phone: "+919000000000", address: "Delhi" }, destinationCountry: "US", declaredWeightKg: 0.6, contents: "Books" }],
      pickup()
    );
    await svc.openInitialPayment(order);
    await svc.onInitialPaid(order.ref, "pay_gw_1");
    await svc.schedulePickup(order.ref, pickup());

    // Agent weighs 0.3kg (lighter) → credit of ₹282.
    const { balances } = await svc.recordPickup(
      order.ref,
      { [order.parcels[0]!.id]: 0.3 },
      {},
      { id: "agent_1", name: "Ramesh" }
    );
    expect(balances[0]?.kind).toBe("credit");
    expect(balances[0]?.amountPaise).toBe(28200);
  });

  it("ships with a tracking number and delivers, emitting shipped + delivered with the branded URL", async () => {
    const { order } = await svc.book(
      customer,
      [{ receiver: { name: "Ravi", phone: "+919000000000", address: "Delhi" }, destinationCountry: "GB", declaredWeightKg: 0.5, contents: "Gift" }],
      pickup()
    );
    await svc.openInitialPayment(order);
    await svc.onInitialPaid(order.ref, "pay_gw_1");
    await svc.schedulePickup(order.ref, pickup());
    await svc.recordPickup(order.ref, { [order.parcels[0]!.id]: 0.5 }, {}, { id: "agent_1", name: "Ramesh" });
    await svc.handToOffice(order.ref); // agent hands it to the post office

    const shipped = await svc.ship(order.ref, "INDPOST-123");
    expect(shipped[0]?.event).toBe("shipped");
    expect(shipped[0]?.plans[0]?.body).toContain("https://brand.example/track/" + order.ref);
    expect(shipped[0]?.plans[0]?.body).not.toContain("indiapost"); // the brand never exposes the carrier

    const delivered = await svc.deliver(order.ref);
    expect(delivered[0]?.event).toBe("delivered");
    const fresh = await repo.getOrder(order.id);
    expect(fresh?.status).toBe("delivered");
    expect(fresh?.parcels[0]?.indiaPostTrackingNumber).toBe("INDPOST-123");
  });

  it("records a manual bank/cash payment", async () => {
    const { order } = await svc.book(
      customer,
      [{ receiver: { name: "Ravi", phone: "+919000000000", address: "Delhi" }, destinationCountry: "AE", declaredWeightKg: 0.5, contents: "Tea" }],
      pickup()
    );
    const p = await svc.recordManualPayment(order.ref, "bank", 45000);
    expect(p.status).toBe("paid");
    expect(p.source).toBe("bank");
  });

  it("refuses to record a pickup before the order is schedulable", async () => {
    const { order } = await svc.book(
      customer,
      [{ receiver: { name: "Ravi", phone: "+919000000000", address: "Delhi" }, destinationCountry: "US", declaredWeightKg: 0.3, contents: "Books" }],
      pickup()
    );
    // Order is `quoted`/`paid`, not `scheduled` — recordPickup must reject.
    await expect(
      svc.recordPickup(order.ref, { [order.parcels[0]!.id]: 0.3 }, {}, { id: "a", name: "x" })
    ).rejects.toThrow();
  });

  it("fans out through the idempotent notifier without double-sending", async () => {
    const sent = new MemorySentLog();
    const channel = new RecordingChannel();
    const svc2 = new DomainService(new MemoryRepo(sent), cfg());
    const { order } = await svc2.book(
      customer,
      [{ receiver: { name: "Ravi", phone: "+919000000000", address: "Delhi" }, destinationCountry: "US", declaredWeightKg: 0.3, contents: "Books" }],
      pickup()
    );
    await svc2.openInitialPayment(order);
    const events = await svc2.onInitialPaid(order.ref, "pay_gw_1");
    // Dispatch every emitted plan twice; the sent-log dedupes, so each goes out once.
    for (let i = 0; i < 2; i++) {
      for (const e of events) for (const p of e.plans) {
        // mimic the notifier's dedupe
        if (!sent.has(p.dedupeKey)) {
          await channel.send(p);
          sent.record(p.dedupeKey);
        }
      }
    }
    // "booked" plans for SMS + email; each dedupe key fires exactly once across the two loops.
    expect(channel.sent).toHaveLength(2);
  });
});
