import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { publicEnv, serverEnv } from "../env";

let client: SupabaseClient | null = null;

/** Service-role client: bypasses RLS, so every caller must authorize the request first. */
export function db(): SupabaseClient {
  client ??= createClient(publicEnv.supabaseUrl(), serverEnv.supabaseServiceRoleKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}
