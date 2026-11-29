// The sticker QR is the one cross-boundary contract: it is printed on a parcel, scanned by the
// agent's phone, and read back by the public tracker. It is versioned and additive so an
// already-printed sticker keeps scanning after we add fields. See spec Section 6.

import QRCode from "qrcode";

export const QR_VERSION = 1;

export interface QrPayload {
  v: number;
  o: string; // order reference
  p: string; // parcel reference
  u: string; // the public, branded tracking URL the customer is sent to
}

// Compact encoding: the payload is tiny, so a JSON string is the QR content. Keep it short —
// QR capacity is real on a 4cm sticker.
export function encode(p: Omit<QrPayload, "v">): string {
  return JSON.stringify({ v: QR_VERSION, ...p });
}

export class QrDecodeError extends Error {
  constructor(
    message: string,
    readonly raw: string
  ) {
    super(message);
    this.name = "QrDecodeError";
  }
}

// Decode and validate. An unknown version is rejected (a new reader refuses an old reader's
// sticker it cannot interpret); an unknown field is ignored (additive). A non-JSON or empty
// scan is a hard error — the agent falls back to manual search.
export function decode(raw: string): QrPayload {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new QrDecodeError("not a courier QR (not JSON)", raw);
  }
  const obj = parsed as Partial<QrPayload>;
  if (typeof obj.v !== "number" || obj.v > QR_VERSION) {
    throw new QrDecodeError(`unsupported QR version ${String(obj.v)}`, raw);
  }
  if (typeof obj.o !== "string" || typeof obj.u !== "string") {
    throw new QrDecodeError("missing order or url", raw);
  }
  // p may be absent on the earliest stickers; default it to the order ref.
  return {
    v: obj.v,
    o: obj.o,
    p: typeof obj.p === "string" ? obj.p : obj.o,
    u: obj.u
  };
}

// A QR data URL for the sticker PDF. Async because the encoder is; call sites await it.
export async function toDataUrl(p: Omit<QrPayload, "v">): Promise<string> {
  return QRCode.toDataURL(encode(p), {
    errorCorrectionLevel: "M", // a 4cm sticker tolerates some damage
    margin: 1,
    width: 400
  });
}
