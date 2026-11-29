// Dispatch the events a domain operation produced, through the live or mock channel, with the
// notifications table as the idempotency store. This is the single place the product sends: the
// service returns plans + their context, the world sends them here. A failed send is returned, not
// swallowed, so the caller can log it for retry.

import "server-only";
import { dispatch, type SendResult, type SentLog } from "../notify/notifier";
import { notifyChannel } from "../notify/adapter";
import { loadConfig } from "../config/env";
import type { EmittedEvent } from "../domain/model";

export async function sendEvents(events: EmittedEvent[], sentLog: SentLog): Promise<SendResult[]> {
  const channel = notifyChannel(loadConfig());
  const out: SendResult[] = [];
  for (const e of events) {
    // `e.ctx` is the exact context the plans were built from; dispatch replans from it and the
    // idempotency store dedupes a re-dispatch of the same event.
    out.push(...(await dispatch(e.event, e.ctx, sentLog, channel)));
  }
  return out;
}
