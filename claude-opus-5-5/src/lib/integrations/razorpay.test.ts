import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  RazorpayError,
  createPaymentLink,
  verifyCheckoutSignature,
  verifyWebhookSignature,
} from "./razorpay";

const hmac = (key: string, data: string) => createHmac("sha256", key).update(data).digest("hex");

describe("verifyCheckoutSignature", () => {
  const sig = hmac("secret", "order_1|pay_1");
  it("accepts Razorpay's signature", () => {
    expect(verifyCheckoutSignature("order_1", "pay_1", sig, "secret")).toBe(true);
  });
  it("rejects a signature for another payment, key or a truncated value", () => {
    expect(verifyCheckoutSignature("order_1", "pay_2", sig, "secret")).toBe(false);
    expect(verifyCheckoutSignature("order_1", "pay_1", sig, "other")).toBe(false);
    expect(verifyCheckoutSignature("order_1", "pay_1", sig.slice(0, 10), "secret")).toBe(false);
    expect(verifyCheckoutSignature("order_1", "pay_1", "", "secret")).toBe(false);
  });
});

describe("verifyWebhookSignature", () => {
  it("checks the raw body byte for byte", () => {
    const body = '{"event":"payment.captured"}';
    expect(verifyWebhookSignature(body, hmac("wh", body), "wh")).toBe(true);
    expect(verifyWebhookSignature(`${body} `, hmac("wh", body), "wh")).toBe(false);
  });
});

describe("API calls", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sends basic auth and surfaces Razorpay's error description", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: { description: "The amount must be atleast INR 1.00" } }), {
        status: 400,
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const call = createPaymentLink(
      { keyId: "rzp_test_x", keySecret: "s" },
      {
        amountPaise: 50,
        description: "Balance",
        referenceId: "ABC",
        customer: { name: "A", contact: "919876543210" },
        callbackUrl: "https://example.com",
        notes: {},
      },
    );
    await expect(call).rejects.toEqual(new RazorpayError("The amount must be atleast INR 1.00", 400));
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.razorpay.com/v1/payment_links");
    expect(init.headers.Authorization).toBe(`Basic ${Buffer.from("rzp_test_x:s").toString("base64")}`);
    expect(JSON.parse(init.body)).toMatchObject({ amount: 50, currency: "INR", notify: { sms: false } });
  });
});
