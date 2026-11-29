// Selects the Razorpay implementation from config. `mock` needs no account (in-memory orders, a
// `settle` test hook, recorded refunds); `live`/`test` talk to the gateway with the configured
// keys. The product never branches on the mode — it only holds a RazorpayClient.

import "server-only";
import type { AppConfig } from "../config/env";
import { LiveRazorpay, MockRazorpay, type RazorpayClient } from "./client";

// Memoized so the create→settle sequence (and any in-flight order) survives across calls within
// a process. In live mode it is the SDK-backed client.
let cached: RazorpayClient | undefined;

export function razorpayClient(cfg: AppConfig): RazorpayClient {
  if (cached) return cached;
  cached = cfg.razorpayMode === "mock" ? new MockRazorpay() : new LiveRazorpay(cfg.razorpayKeyId, cfg.razorpayKeySecret);
  return cached;
}
