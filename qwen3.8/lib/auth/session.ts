// Session + role helpers for server actions and route handlers. The session is the Supabase cookie
// (read via @supabase/ssr); the ROLE is a row in `profiles`. RLS is what enforces a user can only
// touch their own data; these helpers just establish *who* the request is and gate the role for
// the agent/admin areas.

import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { loadConfig } from "../config/env";
import { serviceClient } from "../db/supabase";
import type { Role } from "../domain/model";

// The per-request client. Its anon key + the user's session cookie make RLS run as that user, so
// queries are automatically scoped to them. Writes (setAll) are a no-op in read-only handlers.
export function serverSupabase() {
  const { supabaseUrl, supabaseAnonKey } = loadConfig();
  const cookieStore = cookies();
  return createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (items) => {
        for (const { name, value } of items) cookieStore.set(name, value);
      }
    }
  });
}

export interface SessionUser {
  id: string;
  role: Role;
  name: string;
  phone: string;
  email: string;
}

// Who is this request? Reads the auth user, then their profile row (via the service role, keyed
// on the user's own id — not a privilege escalation). null when unauthenticated.
export async function currentUser(): Promise<SessionUser | null> {
  const supabase = serverSupabase();
  const {
    data: { user }
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await serviceClient()
    .from("profiles")
    .select("role, name, phone, email")
    .eq("id", user.id)
    .maybeSingle();
  if (!data) return null;
  return {
    id: user.id,
    role: data.role,
    name: data.name,
    phone: data.phone ?? "",
    email: data.email ?? ""
  };
}

function err(msg: string): never {
  throw new Error(msg);
}

export async function requireUser(): Promise<SessionUser> {
  const u = await currentUser();
  if (!u) err("authentication required");
  return u;
}

export async function requireRole(role: Role): Promise<SessionUser> {
  const u = await currentUser();
  if (!u || (u.role !== role && u.role !== "admin")) err(`requires the ${role} role`);
  return u;
}

// The client the domain service runs on: RLS-as-user for customer/agent flows, the service role
// for admin flows (which legitimately act across all data).
export function scopedClient(u: SessionUser) {
  return u.role === "admin" ? serviceClient() : serverSupabase();
}
