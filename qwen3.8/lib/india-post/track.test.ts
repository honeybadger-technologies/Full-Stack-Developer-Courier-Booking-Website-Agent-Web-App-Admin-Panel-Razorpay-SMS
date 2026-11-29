import { describe, it, expect } from "vitest";
import { brandedTrackingUrl, normalizeCarrierStatus, ManualTracking } from "./track";

describe("india-post — tracking link", () => {
  it("builds a branded URL, never exposing an India Post domain", () => {
    const u = brandedTrackingUrl("https://brand.example", "BR-1001");
    expect(u).toBe("https://brand.example/track/BR-1001");
    expect(u).not.toContain("indiapost");
  });

  it("strips a trailing slash from the host", () => {
    expect(brandedTrackingUrl("https://brand.example/", "BR-1")).toBe("https://brand.example/track/BR-1");
  });

  it("encodes the order reference", () => {
    expect(brandedTrackingUrl("https://b.co", "BR 1")).toBe("https://b.co/track/BR%201");
  });
});

describe("india-post — status normalisation", () => {
  it("maps common carrier phrases to lifecycle states", () => {
    expect(normalizeCarrierStatus("Delivered").status).toBe("delivered");
    expect(normalizeCarrierStatus("In Transit").status).toBe("in_transit");
    expect(normalizeCarrierStatus("Dispatched from origin").status).toBeUndefined();
    // an unrecognised phrase is kept as a note, never forced into a wrong state
    expect(normalizeCarrierStatus("Dispatched from origin").note).toBe("Dispatched from origin");
  });

  it("manual tracking has nothing to auto-fetch", async () => {
    expect(await new ManualTracking().lookup("IP-123")).toBeUndefined();
  });
});
