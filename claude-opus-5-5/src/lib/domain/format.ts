const inr = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** ₹1,23,456.00 — for the web UI. */
export function formatINR(paise: number): string {
  const sign = paise < 0 ? "-" : "";
  return `${sign}₹${inr.format(Math.abs(paise) / 100)}`;
}

/** Rs. 1,23,456.00 — for PDFs, whose standard fonts cannot encode the rupee sign. */
export function formatINRPlain(paise: number): string {
  const sign = paise < 0 ? "-" : "";
  return `${sign}Rs. ${inr.format(Math.abs(paise) / 100)}`;
}

/** "450 g" below a kilo, "1.25 kg" above. */
export function formatWeight(grams: number): string {
  if (grams < 1000) return `${grams} g`;
  return `${Number((grams / 1000).toFixed(3))} kg`;
}

/** Whole rupees typed by a person → paise. Returns null for anything that is not a money amount. */
export function rupeesToPaise(input: string | number): number | null {
  const s = String(input).trim().replace(/,/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}

/** Indian mobile number → 91XXXXXXXXXX, the shape SMS gateways expect; null if not a mobile. */
export function normalizeIndianMobile(input: string): string | null {
  const digits = input.replace(/\D/g, "");
  const local = digits.length === 12 && digits.startsWith("91") ? digits.slice(2)
    : digits.length === 11 && digits.startsWith("0") ? digits.slice(1)
    : digits;
  return /^[6-9]\d{9}$/.test(local) ? `91${local}` : null;
}

export function mapsLink(parts: string[]): string {
  const q = parts.map((p) => p.trim()).filter(Boolean).join(", ");
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

export function trackingLink(template: string, trackingNumber: string): string {
  const n = encodeURIComponent(trackingNumber);
  return template.includes("{tracking}") ? template.replaceAll("{tracking}", n) : template;
}
