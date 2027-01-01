import { describe, expect, it } from "vitest";
import {
  formatINR,
  formatINRPlain,
  formatWeight,
  mapsLink,
  normalizeIndianMobile,
  rupeesToPaise,
  trackingLink,
} from "./format";

describe("money formatting", () => {
  it("uses Indian digit grouping", () => {
    expect(formatINR(12345600)).toBe("₹1,23,456.00");
    expect(formatINR(5)).toBe("₹0.05");
    expect(formatINR(-23600)).toBe("-₹236.00");
  });
  it("has a PDF-safe variant without the rupee glyph", () => {
    expect(formatINRPlain(135700)).toBe("Rs. 1,357.00");
  });
});

describe("rupeesToPaise", () => {
  it("parses rupee amounts", () => {
    expect(rupeesToPaise("1,357.5")).toBe(135750);
    expect(rupeesToPaise(" 12 ")).toBe(1200);
    expect(rupeesToPaise(0.1)).toBe(10);
  });
  it("rejects what is not an amount", () => {
    for (const bad of ["", "-5", "1.234", "abc", "1e3"]) expect(rupeesToPaise(bad)).toBeNull();
  });
});

describe("formatWeight", () => {
  it("shows grams below a kilo and trimmed kilos above", () => {
    expect(formatWeight(450)).toBe("450 g");
    expect(formatWeight(1000)).toBe("1 kg");
    expect(formatWeight(1250)).toBe("1.25 kg");
    expect(formatWeight(20000)).toBe("20 kg");
  });
});

describe("normalizeIndianMobile", () => {
  it("accepts the common ways people type a mobile", () => {
    for (const s of ["9876543210", "+91 98765 43210", "09876543210", "91-9876543210"]) {
      expect(normalizeIndianMobile(s)).toBe("919876543210");
    }
  });
  it("rejects landlines and junk", () => {
    for (const s of ["1234567890", "98765", "", "+1 415 555 0100"]) {
      expect(normalizeIndianMobile(s)).toBeNull();
    }
  });
});

describe("links", () => {
  it("builds an encoded Google Maps search link", () => {
    expect(mapsLink(["12 MG Road", " ", "Gurugram 122001"])).toBe(
      "https://www.google.com/maps/search/?api=1&query=12%20MG%20Road%2C%20Gurugram%20122001",
    );
  });
  it("fills the tracking template or falls back to the bare page", () => {
    expect(trackingLink("https://t.example/?n={tracking}", "EE 1")).toBe("https://t.example/?n=EE%201");
    expect(trackingLink("https://carrier.example/track", "EE1")).toBe("https://carrier.example/track");
  });
});
