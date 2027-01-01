// Runs the real migration + seed on Postgres (PGlite) and exercises the money-moving functions.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const root = path.resolve(import.meta.dirname, "../..");
const read = (p: string) => readFileSync(path.join(root, p), "utf8");

let db: PGlite;
const CUSTOMER = "11111111-1111-1111-1111-111111111111";
const OTHER = "22222222-2222-2222-2222-222222222222";
const ADMIN = "33333333-3333-3333-3333-333333333333";

async function one<T>(sql: string, params: unknown[] = []): Promise<T> {
  const res = await db.query<T>(sql, params);
  return res.rows[0];
}

function orderJson(overrides: Record<string, unknown> = {}) {
  return {
    service_code: "express",
    country_code: "US",
    sender_name: "Asha Rao",
    sender_phone: "9876543210",
    sender_address1: "12 MG Road",
    sender_city: "Gurugram",
    sender_state: "Haryana",
    sender_pincode: "122001",
    receiver_name: "John Doe",
    receiver_address1: "1 Main St",
    receiver_city: "Austin",
    receiver_postcode: "73301",
    contents_type: "gift",
    items: [{ description: "Books", quantity: 2, value_paise: 100000 }],
    declared_value_paise: 100000,
    declared_weight_g: 900,
    pickup_date: "2027-01-02",
    pickup_slot: "morning",
    base_rate_paise: 100000,
    margin_paise: 15000,
    gst_paise: 20700,
    total_paise: 135700,
    ...overrides,
  };
}

async function book(orders: object[], useCredit = false, customer = CUSTOMER) {
  return one<{ razorpay_payment_id: string | null; amount_due_paise: number; order_ids: string[] }>(
    "select * from create_booking($1, $2::jsonb, $3)",
    [customer, JSON.stringify(orders), useCredit],
  );
}

const balance = async (orderId: string) =>
  (await one<{ b: number }>("select order_balance($1) as b", [orderId])).b;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(read("tests/db/supabase-stubs.sql"));
  const migrations = readdirSync(path.join(root, "supabase/migrations")).sort();
  for (const m of migrations) await db.exec(read(`supabase/migrations/${m}`));
  await db.exec(read("supabase/seed.sql"));
  await db.exec(read("supabase/seed.sql"));
  for (const [id, email, meta] of [
    [CUSTOMER, "asha@example.com", { full_name: "Asha Rao", phone: "9876543210" }],
    [OTHER, "other@example.com", { full_name: "Other" }],
    [ADMIN, "admin@example.com", { role: "admin" }],
  ] as const) {
    await db.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)", [
      id,
      email,
      JSON.stringify(meta),
    ]);
  }
  await db.query("update profiles set role = 'admin' where id = $1", [ADMIN]);
});

afterAll(async () => {
  await db?.close();
});

describe("schema and seed", () => {
  it("seeds rates idempotently for every active country and service", async () => {
    const r = await one<{ n: number; countries: number }>(
      "select count(*)::int as n, count(distinct country_code)::int as countries from rates",
    );
    // 25 countries x (40 express + 40 standard + 8 economy) slabs
    expect(r.countries).toBe(25);
    expect(r.n).toBe(25 * 88);
  });

  it("creates a customer profile for every new auth user, ignoring a role in metadata", async () => {
    await db.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)", [
      "44444444-4444-4444-4444-444444444444",
      "sneaky@example.com",
      JSON.stringify({ role: "admin", full_name: "Sneaky" }),
    ]);
    const p = await one<{ role: string; full_name: string }>(
      "select role, full_name from profiles where id = '44444444-4444-4444-4444-444444444444'",
    );
    expect(p).toEqual({ role: "customer", full_name: "Sneaky" });
  });

  it("computes the Indian financial year in IST", async () => {
    const r = await one<{ a: string; b: string; c: string }>(
      `select financial_year('2027-03-31T18:29:00Z') as a,
              financial_year('2027-03-31T18:31:00Z') as b,
              financial_year('2026-12-01T00:00:00Z') as c`,
    );
    expect(r).toEqual({ a: "2026-27", b: "2027-28", c: "2026-27" });
  });
});

describe("booking and payment", () => {
  it("creates a pending order and books it once the Razorpay payment is captured", async () => {
    const b = await book([orderJson()]);
    expect(b.amount_due_paise).toBe(135700);
    expect(b.order_ids).toHaveLength(1);
    const orderId = b.order_ids[0];

    const before = await one<{ status: string; code: string; invoice_no: string | null }>(
      "select status, code, invoice_no from orders where id = $1",
      [orderId],
    );
    expect(before.status).toBe("pending_payment");
    expect(before.code).toMatch(/^[2-9A-HJKMNP-Z]{8}$/);
    expect(before.invoice_no).toBeNull();

    const booked = await db.query<{ mark_payment_paid: string }>(
      "select * from mark_payment_paid($1, 'pay_TEST1', 135700, null)",
      [b.razorpay_payment_id],
    );
    expect(booked.rows.map((r) => Object.values(r)[0])).toEqual([orderId]);

    const after = await one<{ status: string; invoice_no: string }>(
      "select status, invoice_no from orders where id = $1",
      [orderId],
    );
    expect(after.status).toBe("booked");
    expect(after.invoice_no).toMatch(/^INV\/\d{4}-\d{2}\/\d{6}$/);
    expect(await balance(orderId)).toBe(0);

    // Replayed webhook: no error, nothing newly booked, invoice unchanged.
    const replay = await db.query("select * from mark_payment_paid($1, 'pay_TEST1', 135700, null)", [
      b.razorpay_payment_id,
    ]);
    expect(replay.rows).toHaveLength(0);
    const again = await one<{ invoice_no: string }>("select invoice_no from orders where id = $1", [
      orderId,
    ]);
    expect(again.invoice_no).toBe(after.invoice_no);
  });

  it("rejects a capture whose amount differs from the payment", async () => {
    const b = await book([orderJson()]);
    await expect(
      db.query("select * from mark_payment_paid($1, 'pay_BAD', 100, null)", [b.razorpay_payment_id]),
    ).rejects.toThrow(/amount mismatch/);
    const o = await one<{ status: string }>("select status from orders where id = $1", [
      b.order_ids[0],
    ]);
    expect(o.status).toBe("pending_payment");
  });

  it("assigns consecutive invoice numbers", async () => {
    const a = await book([orderJson()]);
    const b = await book([orderJson()]);
    await db.query("select * from mark_payment_paid($1, 'pay_SEQ_A', 135700, null)", [
      a.razorpay_payment_id,
    ]);
    await db.query("select * from mark_payment_paid($1, 'pay_SEQ_B', 135700, null)", [
      b.razorpay_payment_id,
    ]);
    const rows = await db.query<{ invoice_no: string }>(
      "select invoice_no from orders where id = any($1) order by invoice_no",
      [[a.order_ids[0], b.order_ids[0]]],
    );
    const nums = rows.rows.map((r) => Number(r.invoice_no.split("/")[2]));
    expect(nums[1] - nums[0]).toBe(1);
  });

  it("books a batch with one payment covering every order", async () => {
    const b = await book([orderJson(), orderJson({ total_paise: 50000, country_code: "GB" })]);
    expect(b.amount_due_paise).toBe(185700);
    const batch = await db.query<{ batch_id: string }>(
      "select distinct batch_id from orders where id = any($1)",
      [b.order_ids],
    );
    expect(batch.rows).toHaveLength(1);
    expect(batch.rows[0].batch_id).not.toBeNull();
    const newly = await db.query("select * from mark_payment_paid($1, 'pay_BATCH', 185700, null)", [
      b.razorpay_payment_id,
    ]);
    expect(newly.rows).toHaveLength(2);
  });

  it("rejects an empty booking", async () => {
    await expect(book([])).rejects.toThrow(/non-empty/);
  });
});

describe("reweigh, balance and credit", () => {
  async function bookedOrder(customer = CUSTOMER) {
    const b = await book([orderJson()], false, customer);
    await db.query("select * from mark_payment_paid($1, $2, 135700, null)", [
      b.razorpay_payment_id,
      `pay_${b.razorpay_payment_id}`,
    ]);
    return b.order_ids[0];
  }

  it("creates a balance payment when the parcel is heavier, and clears it when paid", async () => {
    const id = await bookedOrder();
    const r = await one<{ balance_paise: number; balance_payment_id: string }>(
      "select * from record_reweigh($1, 1400, 125000, 15000, 25200, 165200, 'photos/x.jpg', $2)",
      [id, ADMIN],
    );
    expect(r.balance_paise).toBe(29500);
    expect(r.balance_payment_id).toBeTruthy();

    // Reweighing again replaces the open balance payment rather than stacking a second one.
    const r2 = await one<{ balance_paise: number; balance_payment_id: string }>(
      "select * from record_reweigh($1, 1500, 125000, 15000, 25200, 165200, null, $2)",
      [id, ADMIN],
    );
    expect(r2.balance_paise).toBe(29500);
    const first = await one<{ status: string }>("select status from payments where id = $1", [
      r.balance_payment_id,
    ]);
    expect(first.status).toBe("cancelled");

    await db.query("select * from mark_payment_paid($1, 'pay_BAL', 29500, null)", [
      r2.balance_payment_id,
    ]);
    expect(await balance(id)).toBe(0);
    const o = await one<{ actual_weight_g: number; photo_path: string; status: string }>(
      "select actual_weight_g, photo_path, status from orders where id = $1",
      [id],
    );
    expect(o).toEqual({ actual_weight_g: 1500, photo_path: "photos/x.jpg", status: "booked" });
  });

  it("issues account credit for an overpayment and applies it to the next booking", async () => {
    const id = await bookedOrder(OTHER);
    const r = await one<{ balance_paise: number; balance_payment_id: string | null }>(
      "select * from record_reweigh($1, 400, 80000, 15000, 17100, 112100, null, $2)",
      [id, ADMIN],
    );
    expect(r.balance_paise).toBe(-23600);
    expect(r.balance_payment_id).toBeNull();

    await expect(db.query("select issue_credit($1, 23601, $2)", [id, ADMIN])).rejects.toThrow(
      /exceeds/,
    );
    await db.query("select issue_credit($1, 23600, $2)", [id, ADMIN]);
    expect(await balance(id)).toBe(0);
    const credit = await one<{ balance_paise: number }>(
      "select balance_paise from customer_credit where customer_id = $1",
      [OTHER],
    );
    expect(credit.balance_paise).toBe(23600);

    const next = await book([orderJson()], true, OTHER);
    expect(next.amount_due_paise).toBe(135700 - 23600);
    const after = await one<{ balance_paise: number }>(
      "select balance_paise from customer_credit where customer_id = $1",
      [OTHER],
    );
    expect(after.balance_paise).toBe(0);
    expect(await balance(next.order_ids[0])).toBe(135700 - 23600);
  });

  it("books immediately when account credit covers the whole order", async () => {
    const C = "55555555-5555-5555-5555-555555555555";
    await db.query("insert into auth.users (id, email) values ($1, 'rich@example.com')", [C]);
    await db.query(
      "insert into credit_ledger (customer_id, amount_paise, reason) values ($1, 500000, 'goodwill')",
      [C],
    );
    const b = await book([orderJson()], true, C);
    expect(b.razorpay_payment_id).toBeNull();
    expect(b.amount_due_paise).toBe(0);
    const o = await one<{ status: string }>("select status from orders where id = $1", [
      b.order_ids[0],
    ]);
    expect(o.status).toBe("booked");
  });

  it("reserves refunds so two concurrent refunds cannot both pay out", async () => {
    const id = await bookedOrder();
    await db.query("select * from record_reweigh($1, 400, 80000, 15000, 17100, 112100, null, $2)", [id, ADMIN]);
    const r = await one<{ id: string }>("select reserve_refund($1, 23600, null, $2) as id", [id, ADMIN]);
    await expect(db.query("select reserve_refund($1, 23600, null, $2)", [id, ADMIN])).rejects.toThrow(/exceeds/);
    await expect(db.query("select issue_credit($1, 1, $2)", [id, ADMIN])).rejects.toThrow(/exceeds/);
    expect(await balance(id)).toBe(-23600);

    const first = await one<{ c: boolean }>("select complete_refund($1, 'rfnd_1', $2) as c", [r.id, ADMIN]);
    const replay = await one<{ c: boolean }>("select complete_refund($1, 'rfnd_1', null) as c", [r.id]);
    expect([first.c, replay.c]).toEqual([true, false]);
    expect(await balance(id)).toBe(0);
  });

  it("frees a reservation when Razorpay rejects the refund", async () => {
    const id = await bookedOrder();
    await db.query("select * from record_reweigh($1, 400, 80000, 15000, 17100, 112100, null, $2)", [id, ADMIN]);
    const r = await one<{ id: string }>("select reserve_refund($1, 23600, null, $2) as id", [id, ADMIN]);
    await db.query("select release_refund($1)", [r.id]);
    await db.query("select issue_credit($1, 23600, $2)", [id, ADMIN]);
    expect(await balance(id)).toBe(0);
  });

  it("records money paid on a superseded balance link as an overpayment", async () => {
    const id = await bookedOrder();
    const first = await one<{ balance_payment_id: string }>(
      "select * from record_reweigh($1, 1400, 125000, 15000, 25200, 165200, null, $2)", [id, ADMIN]);
    const second = await one<{ balance_payment_id: string }>(
      "select * from record_reweigh($1, 1400, 125000, 15000, 25200, 165200, null, $2)", [id, ADMIN]);
    await db.query("select * from mark_payment_paid($1, 'pay_LATE1', 29500, null)", [second.balance_payment_id]);
    // The customer also pays the old SMS link: recorded, not rejected.
    await db.query("select * from mark_payment_paid($1, 'pay_LATE2', 29500, null)", [first.balance_payment_id]);
    expect(await balance(id)).toBe(-29500);
  });

  it("refuses to reweigh an unpaid order", async () => {
    const b = await book([orderJson()]);
    await expect(
      db.query("select * from record_reweigh($1, 400, 1, 1, 1, 3, null, $2)", [b.order_ids[0], ADMIN]),
    ).rejects.toThrow(/cannot be reweighed/);
  });
});

describe("manual payments and status", () => {
  it("books an order paid by bank transfer and cancels stale payment links", async () => {
    const b = await book([orderJson()]);
    const newly = await db.query("select * from record_manual_payment($1, 'bank_transfer', 135700, 'UTR123', $2)", [
      b.order_ids[0],
      ADMIN,
    ]);
    expect(newly.rows).toHaveLength(1);
    const p = await one<{ method: string; reference: string; recorded_by: string }>(
      "select p.method, p.reference, p.recorded_by from payments p join payment_allocations a on a.payment_id = p.id where a.order_id = $1 and p.status = 'paid'",
      [b.order_ids[0]],
    );
    expect(p).toEqual({ method: "bank_transfer", reference: "UTR123", recorded_by: ADMIN });
  });

  it("closes the online booking payment once a bank transfer settles the order", async () => {
    const b = await book([orderJson()]);
    await db.query("select * from record_manual_payment($1, 'cash', 135700, '', $2)", [b.order_ids[0], ADMIN]);
    const p = await one<{ status: string }>("select status from payments where id = $1", [b.razorpay_payment_id]);
    expect(p.status).toBe("cancelled");
  });

  it("keeps a batch payment open when only one of its orders is paid another way", async () => {
    const b = await book([orderJson(), orderJson()]);
    await db.query("select * from record_manual_payment($1, 'cash', 135700, '', $2)", [b.order_ids[0], ADMIN]);
    const p = await one<{ status: string }>("select status from payments where id = $1", [b.razorpay_payment_id]);
    expect(p.status).toBe("created");
  });

  it("rejects razorpay as a manual payment method", async () => {
    const b = await book([orderJson()]);
    await expect(
      db.query("select * from record_manual_payment($1, 'razorpay', 135700, '', $2)", [
        b.order_ids[0],
        ADMIN,
      ]),
    ).rejects.toThrow(/bank_transfer or cash/);
  });

  it("stores the tracking number and timestamps when shipped, and logs the timeline", async () => {
    const b = await book([orderJson()]);
    await db.query("select * from mark_payment_paid($1, 'pay_SHIP', 135700, null)", [
      b.razorpay_payment_id,
    ]);
    const id = b.order_ids[0];
    const changed = await one<{ c: boolean }>(
      "select set_order_status($1, 'shipped', '', ' EE123456789IN ', $2) as c",
      [id, ADMIN],
    );
    expect(changed.c).toBe(true);
    const unchanged = await one<{ c: boolean }>(
      "select set_order_status($1, 'shipped', '', null, $2) as c",
      [id, ADMIN],
    );
    expect(unchanged.c).toBe(false);
    const o = await one<{ tracking_number: string; shipped_at: string | null }>(
      "select tracking_number, shipped_at from orders where id = $1",
      [id],
    );
    expect(o.tracking_number).toBe("EE123456789IN");
    expect(o.shipped_at).not.toBeNull();
    const events = await db.query<{ status: string }>(
      "select status from order_events where order_id = $1 and status is not null order by id",
      [id],
    );
    expect(events.rows.map((e) => e.status)).toEqual(["pending_payment", "booked", "shipped"]);
  });

  it("turns everything paid on a cancelled order into a refundable overpayment", async () => {
    const b = await book([orderJson()]);
    await db.query("select * from mark_payment_paid($1, 'pay_CANCEL', 135700, null)", [b.razorpay_payment_id]);
    const id = b.order_ids[0];
    await db.query("select set_order_status($1, 'cancelled', 'customer request', null, $2)", [id, ADMIN]);
    expect(await balance(id)).toBe(-135700);
    await db.query("select issue_credit($1, 135700, $2)", [id, ADMIN]);
    expect(await balance(id)).toBe(0);
  });

  it("never reopens a cancelled order or ships an unpaid one", async () => {
    const paid = await book([orderJson()]);
    await db.query("select * from mark_payment_paid($1, 'pay_REOPEN', 135700, null)", [paid.razorpay_payment_id]);
    await db.query("select set_order_status($1, 'cancelled', '', null, $2)", [paid.order_ids[0], ADMIN]);
    await expect(db.query("select set_order_status($1, 'booked', '', null, $2)", [paid.order_ids[0], ADMIN])).rejects.toThrow(/cannot be reopened/);
    const unpaid = await book([orderJson()]);
    await expect(db.query("select set_order_status($1, 'shipped', '', 'EE1', $2)", [unpaid.order_ids[0], ADMIN])).rejects.toThrow(/not paid/);
  });

  it("will not mark an unpaid order as booked", async () => {
    const b = await book([orderJson()]);
    await expect(
      db.query("select set_order_status($1, 'booked', '', null, $2)", [b.order_ids[0], ADMIN]),
    ).rejects.toThrow(/not paid/);
  });
});

describe("replace_rates", () => {
  it("replaces only the pairs in the upload, atomically", async () => {
    const n = await one<{ n: number }>(
      "select replace_rates($1::jsonb) as n",
      [JSON.stringify([
        { country_code: "np", service_code: "economy", max_weight_g: 500, price_paise: 100 },
        { country_code: "NP", service_code: "economy", max_weight_g: 1000, price_paise: 200 },
      ])],
    );
    expect(n.n).toBe(2);
    const np = await db.query<{ max_weight_g: number }>(
      "select max_weight_g from rates where country_code = 'NP' and service_code = 'economy' order by 1",
    );
    expect(np.rows.map((r) => r.max_weight_g)).toEqual([500, 1000]);
    const express = await one<{ n: number }>(
      "select count(*)::int as n from rates where country_code = 'NP' and service_code = 'express'",
    );
    expect(express.n).toBe(40);
  });

  it("leaves the old rates untouched when any row is invalid", async () => {
    await expect(
      db.query("select replace_rates($1::jsonb)", [JSON.stringify([
        { country_code: "LK", service_code: "economy", max_weight_g: 500, price_paise: 100 },
        { country_code: "LK", service_code: "economy", max_weight_g: -1, price_paise: 100 },
      ])]),
    ).rejects.toThrow();
    const lk = await one<{ n: number }>(
      "select count(*)::int as n from rates where country_code = 'LK' and service_code = 'economy'",
    );
    expect(lk.n).toBe(8);
  });
});

describe("row-level security", () => {
  async function as<T>(role: "anon" | "authenticated", sub: string | null, sql: string) {
    await db.exec(`set role ${role}`);
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [sub ?? ""]);
    try {
      return await db.query<T>(sql);
    } finally {
      await db.exec("reset role");
    }
  }

  it("lets a customer read only their own orders", async () => {
    await book([orderJson()], false, OTHER);
    const mine = await as<{ customer_id: string }>(
      "authenticated",
      CUSTOMER,
      "select customer_id from orders",
    );
    expect(mine.rows.length).toBeGreaterThan(0);
    expect(new Set(mine.rows.map((r) => r.customer_id))).toEqual(new Set([CUSTOMER]));
  });

  it("hides orders and payments from anonymous visitors but shows rates", async () => {
    const orders = await as("anon", null, "select * from orders");
    expect(orders.rows).toHaveLength(0);
    const payments = await as("anon", null, "select * from payments");
    expect(payments.rows).toHaveLength(0);
    const rates = await as<{ n: number }>("anon", null, "select count(*)::int as n from rates");
    expect(rates.rows[0].n).toBeGreaterThan(0);
  });

  it("blocks customers from calling the booking functions directly", async () => {
    await expect(
      as("authenticated", CUSTOMER, `select * from create_booking('${CUSTOMER}', '[]', false)`),
    ).rejects.toThrow(/permission denied/);
  });

  it("lets service_role (the server) book and read through the migration's own grants", async () => {
    await db.exec("set role service_role");
    try {
      const b = await book([orderJson()]);
      expect(b.amount_due_paise).toBe(135700);
      const r = await one<{ n: number }>("select count(*)::int as n from order_balances where order_id = $1", [b.order_ids[0]]);
      expect(r.n).toBe(1);
    } finally {
      await db.exec("reset role");
    }
  });

  it("blocks customers from writing to their orders", async () => {
    await expect(
      as("authenticated", CUSTOMER, "update orders set total_paise = 1"),
    ).rejects.toThrow(/permission denied/);
  });
});
