// The composition root. A server action calls `makeService(u)` to get a DomainService wired to the
// right trust level (RLS-as-user for customer/agent, service role for admin), the live rate table,
// and the env-driven config. Everything the service composes — pricing, status machine,
// reconciliation, notifications — is the tested pure layer; this file only wires it to the world.

import "server-only";
import { DomainService, type ServiceConfig } from "../domain/service";
import { SupabaseRepo } from "../db/repo";
import { scopedClient, type SessionUser } from "../auth/session";
import { serviceClient } from "../db/supabase";
import { loadConfig } from "../config/env";
import { rateTableFromDb } from "./rates";

async function service(rateTable: Awaited<ReturnType<typeof rateTableFromDb>>): Promise<ServiceConfig> {
  const cfg = loadConfig();
  return {
    rateTable,
    trackHost: cfg.trackUrl,
    balanceHost: cfg.trackUrl, // the balance link lives on the brand host
    gstRateBps: cfg.gstRateBps,
    brand: cfg.brandName
  };
}

// Per-request: the admin may have edited the rate table since the last call, so it is fetched here
// rather than cached.
async function make(): Promise<ServiceConfig> {
  return service(await rateTableFromDb());
}

// A service for customer/agent flows: RLS runs as the user.
export async function makeService(u: SessionUser): Promise<DomainService> {
  const cfg = await make();
  return new DomainService(new SupabaseRepo(scopedClient(u)), cfg);
}

// A service for the webhook and admin flows: the service role, which legitimately acts across data.
export async function makeServiceAdmin(): Promise<DomainService> {
  const cfg = await make();
  return new DomainService(new SupabaseRepo(serviceClient()), cfg);
}
