// Razorpay webhook signature verification. The webhook is the source of truth for "paid" —
// the browser redirect is not — so the signature check is a security boundary, not a nicety.
// A forged webhook that skipped this would mark an unpaid order paid.

import { createHmac, timingSafeEqual } from "node:crypto";

// HMAC-SHA256 over the RAW request body with the webhook secret, hex-encoded — exactly what
// Razorpay signs. The raw body must be compared, not a re-serialised JSON, or the hash
// will not match.
export function sign(rawBody: string | Buffer, secret: string): string {
  return createHmac("sha256", secret).update(rawBody).digest("hex");
}

// Constant-time compare so a timing side channel can't leak the signature.
export function verifySignature(
  rawBody: string | Buffer,
  signature: string,
  secret: string
): boolean {
  const expected = sign(rawBody, secret);
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(signature || "", "hex");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
