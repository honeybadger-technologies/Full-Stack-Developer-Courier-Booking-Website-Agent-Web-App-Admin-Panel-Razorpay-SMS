// Selects the carrier-tracking implementation from config. India Post has no public international
// tracking API, so both `live` and `mock` use manual entry: the admin pastes the portal status and
// we normalise it. The seam (CarrierTracking) exists so a future carrier API drops in without
// touching callers.

import { ManualTracking, type CarrierTracking } from "./track";

export function carrierTracking(): CarrierTracking {
  // No live lookup exists today; the interface is the future-proofing.
  return new ManualTracking();
}
