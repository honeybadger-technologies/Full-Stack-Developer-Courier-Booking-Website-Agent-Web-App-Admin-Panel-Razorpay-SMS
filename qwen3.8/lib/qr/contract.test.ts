import { describe, it, expect } from "vitest";
import { encode, decode, toDataUrl, QrDecodeError, QR_VERSION } from "./contract";

describe("qr — encode/decode round trip", () => {
  it("round-trips the contract payload", () => {
    const raw = encode({ o: "BR-1001", p: "BR-1001-P1", u: "https://brand.example/track/BR-1001" });
    const p = decode(raw);
    expect(p.v).toBe(QR_VERSION);
    expect(p.o).toBe("BR-1001");
    expect(p.p).toBe("BR-1001-P1");
    expect(p.u).toBe("https://brand.example/track/BR-1001");
  });

  it("is additive: an old sticker without p still decodes, defaulting p to the order", () => {
    const oldV1 = JSON.stringify({ v: 1, o: "BR-9", u: "https://brand.example/track/BR-9" });
    expect(decode(oldV1).p).toBe("BR-9");
  });

  it("ignores unknown fields (a future field on an old reader)", () => {
    const raw = JSON.stringify({ v: 1, o: "X", u: "u", brandTag: "ignored" });
    expect(decode(raw)).toMatchObject({ o: "X", u: "u" });
  });

  it("rejects a version this reader cannot interpret", () => {
    expect(() => decode(JSON.stringify({ v: 99, o: "X", u: "u" }))).toThrow(QrDecodeError);
  });

  it("rejects a non-JSON scan (the agent then falls back to search)", () => {
    expect(() => decode("not a qr")).toThrow(QrDecodeError);
    expect(() => decode("")).toThrow(QrDecodeError);
  });
});

describe("qr — render", () => {
  it("renders a QR as a data URL", async () => {
    const url = await toDataUrl({ o: "BR-1", p: "BR-1-P1", u: "https://brand.example/track/BR-1" });
    expect(url.startsWith("data:image/png;base64,")).toBe(true);
  });
});
