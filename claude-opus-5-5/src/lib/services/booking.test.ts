import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Profile } from "../db/types";

const rpc = vi.fn();
vi.mock("../supabase/admin", () => ({ db: () => ({ rpc: (...a: unknown[]) => ({ single: () => rpc(...a) }) }) }));
vi.mock("next/server", () => ({ after: (fn: () => unknown) => fn() }));
const notifyOrder = vi.fn();
vi.mock("./notify", () => ({ notifyOrder: (...a: unknown[]) => notifyOrder(...a) }));
vi.mock("./catalogue", () => ({
  getSettings: async () => ({
    margin_flat_paise: 15000, margin_percent_bps: 0, gst_rate_bps: 1800,
    pickup_pincode_prefixes: ["110", "122"], pickup_cutoff_hour: 14,
  }),
  getServices: async () => [{ code: "express" }],
  getCountries: async () => [{ code: "US", name: "United States" }],
  getRates: async () => [
    { service_code: "express", max_weight_g: 500, price_paise: 100000 },
    { service_code: "express", max_weight_g: 1000, price_paise: 125000 },
  ],
}));

const { createBooking } = await import("./booking");

const customer = { id: "c1" } as Profile;
// Friday 1 Jan 2027, 10:00 IST
const now = new Date("2027-01-01T04:30:00Z");
const input = (over: Record<string, unknown> = {}) => ({
  sender: {
    sender_name: "Asha", sender_phone: "9876543210", sender_address1: "12 MG Road",
    sender_city: "Gurugram", sender_state: "Haryana", sender_pincode: "122001",
  },
  pickup: { pickup_date: "2027-01-01", pickup_slot: "morning" },
  parcels: [{
    service_code: "express", country_code: "US", receiver_name: "John", receiver_address1: "1 Main",
    receiver_city: "Austin", contents_type: "gift",
    items: [{ description: "Books", quantity: 2, value_paise: 50000 }],
    declared_weight_g: 800,
    total_paise: 1, base_rate_paise: 1,
  }],
  ...over,
});

beforeEach(() => {
  rpc.mockReset();
  notifyOrder.mockReset();
});

describe("createBooking", () => {
  it("prices on the server and ignores prices sent by the browser", async () => {
    rpc.mockResolvedValue({ data: { razorpay_payment_id: "p1", amount_due_paise: 165200, order_ids: ["o1"] }, error: null });
    const res = await createBooking(customer, input(), now);
    expect(res).toEqual({ ok: true, paymentId: "p1", orderIds: ["o1"], amountDuePaise: 165200 });
    const [fn, args] = rpc.mock.calls[0];
    expect(fn).toBe("create_booking");
    expect(args.p_customer_id).toBe("c1");
    expect(args.p_orders[0]).toMatchObject({
      base_rate_paise: 125000, margin_paise: 15000, gst_paise: 25200, total_paise: 165200,
      declared_value_paise: 100000, sender_pincode: "122001", pickup_date: "2027-01-01",
    });
    expect(notifyOrder).not.toHaveBeenCalled();
  });

  it("rejects an unserviceable pincode, a past pickup date and an over-limit weight together", async () => {
    const bad = input({
      sender: { ...input().sender, sender_pincode: "400001" },
      pickup: { pickup_date: "2026-12-31", pickup_slot: "morning" },
    });
    (bad.parcels as { declared_weight_g: number }[])[0].declared_weight_g = 1200;
    const res = await createBooking(customer, bad, now);
    expect(res).toEqual({
      ok: false,
      errors: {
        "sender.sender_pincode": expect.stringMatching(/pincode/),
        "pickup.pickup_date": expect.any(String),
        "parcels.0.declared_weight_g": expect.any(String),
      },
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("returns field errors for malformed input", async () => {
    const res = await createBooking(customer, { sender: {}, pickup: {}, parcels: [] }, now);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.errors["sender.sender_name"]).toBeTruthy();
  });

  it("sends booking confirmations straight away when credit covers everything", async () => {
    rpc.mockResolvedValue({ data: { razorpay_payment_id: null, amount_due_paise: 0, order_ids: ["o1", "o2"] }, error: null });
    await createBooking(customer, input(), now);
    expect(notifyOrder.mock.calls).toEqual([["o1", "booked"], ["o2", "booked"]]);
  });

  it("hides database errors from the customer", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "XX000", message: "boom" } });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await createBooking(customer, input(), now);
    expect(res).toEqual({ ok: false, errors: { form: expect.not.stringMatching(/boom/) } });
  });
});
