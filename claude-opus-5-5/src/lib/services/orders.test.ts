import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Order, Profile } from "../db/types";

let order: Partial<Order> | null;
const assigned: unknown[] = [];
const rpc = vi.fn();
const upload = vi.fn();
vi.mock("../supabase/admin", () => ({
  db: () => ({
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: order }) }) }),
      update: (v: unknown) => ({ eq: () => ({ is: async () => assigned.push(v) }) }),
    }),
    rpc: (...a: unknown[]) => ({ single: () => rpc(...a) }),
    storage: { from: () => ({ upload: (...a: unknown[]) => upload(...a) }) },
  }),
}));
vi.mock("next/server", () => ({ after: (fn: () => unknown) => fn() }));
const notifyOrder = vi.fn();
vi.mock("./notify", () => ({ notifyOrder: (...a: unknown[]) => notifyOrder(...a) }));
const createBalanceLink = vi.fn();
const returnOverpayment = vi.fn();
vi.mock("./payments", () => ({
  createBalanceLink: (...a: unknown[]) => createBalanceLink(...a),
  cancelSupersededLinks: async () => {},
  returnOverpayment: (...a: unknown[]) => returnOverpayment(...a),
}));
let policy: "credit" | "refund" = "credit";
vi.mock("./catalogue", () => ({
  getSettings: async () => ({ margin_flat_paise: 15000, margin_percent_bps: 0, gst_rate_bps: 1800, overpayment_policy: policy }),
  getRates: async () => [
    { service_code: "express", max_weight_g: 500, price_paise: 80000 },
    { service_code: "express", max_weight_g: 1000, price_paise: 100000 },
    { service_code: "express", max_weight_g: 1500, price_paise: 125000 },
  ],
}));

const { reweigh, OrderError } = await import("./orders");

const ORDER_ID = "00000000-0000-0000-0000-00000000000a";
const agent = { id: "agent-1", role: "agent" } as Profile;
const admin = { id: "admin-1", role: "admin" } as Profile;
const photo = new File([new Uint8Array(10)], "p.jpg", { type: "image/jpeg" });

beforeEach(() => {
  order = { id: ORDER_ID, code: "ABCDEFGH", status: "booked", country_code: "US", service_code: "express", declared_weight_g: 900, photo_path: null };
  policy = "credit";
  for (const m of [rpc, upload, notifyOrder, createBalanceLink, returnOverpayment]) m.mockReset();
  upload.mockResolvedValue({ error: null });
});

describe("reweigh", () => {
  it("reprices a heavier parcel, sends a payment link by SMS and reports the balance", async () => {
    rpc.mockResolvedValue({ data: { balance_paise: 29500, balance_payment_id: "bal-1" }, error: null });
    createBalanceLink.mockResolvedValue("https://rzp.io/l/x");
    const res = await reweigh(agent, ORDER_ID, 1400, photo);
    expect(res).toEqual({ balancePaise: 29500, outcome: "collect", newTotalPaise: 165200, paymentUrl: "https://rzp.io/l/x" });
    const [fn, args] = rpc.mock.calls[0];
    expect(fn).toBe("record_reweigh");
    expect(args).toMatchObject({ p_actual_weight_g: 1400, p_base_rate_paise: 125000, p_total_paise: 165200, p_actor: "agent-1" });
    expect(args.p_photo_path).toMatch(new RegExp(`^${ORDER_ID}/\\d+\\.jpg$`));
    expect(createBalanceLink).toHaveBeenCalledWith(expect.objectContaining({ actual_weight_g: 1400 }), "bal-1", 29500);
    expect(notifyOrder).toHaveBeenCalledWith(ORDER_ID, "balance_due", { amountPaise: 29500, paymentUrl: "https://rzp.io/l/x" });
    expect(assigned).toContainEqual({ agent_id: "agent-1" });
  });

  it("returns an overpayment using the configured policy", async () => {
    policy = "refund";
    rpc.mockResolvedValue({ data: { balance_paise: -23600, balance_payment_id: null }, error: null });
    returnOverpayment.mockResolvedValue("refund");
    const res = await reweigh(admin, ORDER_ID, 400, photo);
    expect(res.returnedAs).toBe("refund");
    expect(returnOverpayment).toHaveBeenCalledWith(ORDER_ID, 23600, "refund", "admin-1");
    expect(notifyOrder).not.toHaveBeenCalled();
  });

  it("leaves an agent's lower weight for the office to approve before any money goes back", async () => {
    rpc.mockResolvedValue({ data: { balance_paise: -23600, balance_payment_id: null }, error: null });
    const res = await reweigh(agent, ORDER_ID, 400, photo);
    expect(res.returnedAs).toBe("pending_review");
    expect(returnOverpayment).not.toHaveBeenCalled();
  });

  it("stops agents reweighing another agent's pickup or a parcel already picked up", async () => {
    order = { ...order, agent_id: "someone-else" };
    await expect(reweigh(agent, ORDER_ID, 900, photo)).rejects.toThrow(/another agent/);
    order = { ...order, agent_id: "agent-1", status: "picked_up" };
    await expect(reweigh(agent, ORDER_ID, 900, photo)).rejects.toThrow(/already been picked up/);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("requires a photo the first time", async () => {
    await expect(reweigh(agent, ORDER_ID, 900, null)).rejects.toThrow(/photo/);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("refuses a weight over the booked service's limit before touching storage", async () => {
    await expect(reweigh(agent, ORDER_ID, 2000, photo)).rejects.toBeInstanceOf(OrderError);
    expect(upload).not.toHaveBeenCalled();
  });

  it("refuses unpaid orders and non-image uploads", async () => {
    order = { ...order, status: "pending_payment" };
    await expect(reweigh(agent, ORDER_ID, 900, photo)).rejects.toThrow(/paid/);
    order = { ...order, status: "booked" };
    const pdf = new File(["x"], "a.pdf", { type: "application/pdf" });
    await expect(reweigh(agent, ORDER_ID, 900, pdf)).rejects.toThrow(/JPEG/);
  });

  it("rejects fractional or absurd weights", async () => {
    for (const w of [0, -5, 10.5, 50000]) await expect(reweigh(agent, ORDER_ID, w, photo)).rejects.toThrow(/grams/);
  });
});
