// Three Supabase clients, each with a distinct trust level — the difference is who RLS scopes to:
//
//  - browserClient(): the anon key, used in React components. RLS enforces the caller's
//    identity via the cookie, so a customer only ever sees their own rows.
//  - serverClient(token?): the anon key PLUS the user's session token, used in server actions
//    and Route Handlers so RLS runs as that user. Without a token it is the anon client.
//  - serviceClient(): the service role, which BYPASSES RLS. Used only for trusted server paths
//    — the Razorpay webhook, notification fan-out, and admin operations. Never import it into a
//    route that runs an end-user's query.
//
// The clients are untyped: the row shapes live in ./types as the documented contract, and
// lib/db/repo.ts casts each query's result to that shape. RLS (the migration) is the
// authorization control; the types are a convenience, not the guard.

import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { loadConfig } from "../config/env";

// The browser and the per-request server client share the anon key; memoize the browser one so we
// do not build a new client on every import. The service client is built fresh on demand.
let anon: SupabaseClient | undefined;

export function browserClient(): SupabaseClient {
  if (anon) return anon;
  const { supabaseUrl, supabaseAnonKey } = loadConfig();
  anon = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      // The cookie carries the session the server reads to run RLS as the right user.
      detectSessionInUrl: true
    }
  });
  return anon;
}

// The server client. Pass the user's Bearer token (from cookies or the Authorization header) so
// RLS evaluates as that user; omit it for anon server-side reads.
export function serverClient(token?: string): SupabaseClient {
  const { supabaseUrl, supabaseAnonKey } = loadConfig();
  return createClient(supabaseUrl, supabaseAnonKey, {
    global: {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined
    }
  });
}

// The service role bypasses RLS. Built on demand so it is never cached on a long-lived path that
// might otherwise be handed to user code.
export function serviceClient(): SupabaseClient {
  const { supabaseUrl, supabaseServiceRoleKey } = loadConfig();
  return createClient(supabaseUrl, supabaseServiceRoleKey);
}
