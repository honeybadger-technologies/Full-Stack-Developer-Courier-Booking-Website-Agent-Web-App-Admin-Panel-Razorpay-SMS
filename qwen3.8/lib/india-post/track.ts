// India Post has no public international tracking API, so "tracking" is: the admin records the
// India Post tracking number on the parcel, and the branded tracker shows the status WE hold
// (manual updates + optional carrier polling). This file owns the link the customer is sent to
// and the mapping from a pasted carrier status to our lifecycle state. The brand is what the
// customer sees; "India Post" never appears to them.

import type { ParcelStatus } from "../status/machine";

// The customer's tracking link, on the brand's host. Never an India Post URL.
export function brandedTrackingUrl(host: string, orderRef: string): string {
  const base = host.replace(/\/$/, "");
  return `${base}/track/${encodeURIComponent(orderRef)}`;
}

// A pasted carrier status string, normalised to one of our lifecycle states. Admin pastes
// free text from the India Post portal; we map the common phrases, and unknown text is left
// as a free-text note rather than forcing a wrong transition.
const CARRIER_TO_STATUS: Record<string, ParcelStatus> = {
  "dispatched": "shipped",
  "in transit": "in_transit",
  "transit": "in_transit",
  "out for delivery": "in_transit",
  "delivered": "delivered"
};

export interface NormalizedStatus {
  status?: ParcelStatus; // a recognised lifecycle state
  note: string; // the raw text, always kept for the audit trail
}

export function normalizeCarrierStatus(raw: string): NormalizedStatus {
  const key = raw.trim().toLowerCase();
  const status = CARRIER_TO_STATUS[key];
  return { status, note: raw.trim() };
}

// There is no live international lookup. This is the seam: in `live` mode an admin pastes the
// portal status; in `mock` mode it is a no-op. Kept behind an interface so a future carrier
// API drops in without touching callers.
export interface CarrierTracking {
  lookup(trackingNumber: string): Promise<NormalizedStatus | undefined>;
}

export class ManualTracking implements CarrierTracking {
  // Returns undefined: nothing to auto-fetch. The admin records status by hand.
  async lookup(_trackingNumber: string): Promise<NormalizedStatus | undefined> {
    return undefined;
  }
}
