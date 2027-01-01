import { describe, expect, it } from "vitest";
import { codeFromScan } from "./scan";

describe("codeFromScan", () => {
  it("reads a bare order code, in any case, with whitespace", () => {
    expect(codeFromScan(" 7kq2m9xa\n")).toBe("7KQ2M9XA");
  });
  it("reads a tracking URL that ends in a code", () => {
    expect(codeFromScan("https://example.com/track/7KQ2M9XA/")).toBe("7KQ2M9XA");
  });
  it("rejects other QR payloads", () => {
    for (const s of ["", "hello world", "7KQ2M9X", "7KQ2M9XAB", "https://example.com/", "0000OOOO", "ABC7KQ2M9XA"]) {
      expect(codeFromScan(s)).toBeNull();
    }
  });
});
