import { describe, expect, it } from "vitest";
import { NOTIFY_EVENTS, buildMessage, messageHtml } from "./messages";

const ctx = {
  brand: "ParcelBridge",
  customerName: "Asha",
  orderCode: "7KQ2M9XA",
  countryName: "United States",
  trackUrl: "https://example.com/track/7KQ2M9XA",
};

describe("buildMessage", () => {
  it("builds every event with the order code and a link in the SMS variables", () => {
    for (const e of NOTIFY_EVENTS) {
      const m = buildMessage(e, { ...ctx, amountPaise: 29500, paymentUrl: "https://rzp.io/x" });
      expect(m.subject).toContain("7KQ2M9XA");
      expect(m.smsVars.order).toBe("7KQ2M9XA");
      expect(m.smsVars.link).toMatch(/^https:/);
    }
  });

  it("includes the tracking number when shipped", () => {
    const m = buildMessage("shipped", { ...ctx, trackingNumber: "EE123456789IN" });
    expect(m.smsVars.tracking).toBe("EE123456789IN");
    expect(m.text).toContain("EE123456789IN");
  });

  it("sends the payment link and amount for a balance", () => {
    const m = buildMessage("balance_due", { ...ctx, amountPaise: 29500, paymentUrl: "https://rzp.io/x" });
    expect(m.smsVars).toMatchObject({ amount: "₹295.00", link: "https://rzp.io/x" });
  });

  it("never mentions the underlying carrier", () => {
    for (const e of NOTIFY_EVENTS) expect(buildMessage(e, ctx).text).not.toMatch(/india post/i);
  });
});

describe("messageHtml", () => {
  it("escapes customer-controlled text and links URLs", () => {
    const html = messageHtml("B", buildMessage("booked", { ...ctx, customerName: "<script>x</script>" }));
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain('<a href="https://example.com/track/7KQ2M9XA">');
  });
});
