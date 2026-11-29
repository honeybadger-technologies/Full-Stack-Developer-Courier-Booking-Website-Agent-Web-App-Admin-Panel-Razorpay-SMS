"use server";
// Auth actions. Customers self-register; agents and admins are provisioned by an admin (their
// profiles are inserted with the right role). A new self-register is always a `customer`.

import { serverSupabase, requireUser } from "../auth/session";
import { serviceClient } from "../db/supabase";

export async function signIn(email: string, password: string): Promise<{ ok: boolean; error?: string }> {
  const supabase = serverSupabase();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  return { ok: error === null, error: error?.message };
}

export async function signOut(): Promise<void> {
  const supabase = serverSupabase();
  await supabase.auth.signOut();
}

// Self-registration: a customer. Creates the auth user and the profile row in one action.
export async function registerCustomer(input: {
  name: string;
  email: string;
  phone: string;
  password: string;
}): Promise<{ ok: boolean; error?: string }> {
  const supabase = serverSupabase();
  const { data, error } = await supabase.auth.signUp({
    email: input.email,
    password: input.password
  });
  if (error) return { ok: false, error: error.message };
  const user = data.user;
  if (!user) return { ok: false, error: "sign-up returned no user" };

  // The profile row must exist before the customer can do anything; the service role writes it.
  const { error: perr } = await serviceClient()
    .from("profiles")
    .upsert(
      { id: user.id, role: "customer", name: input.name, phone: input.phone, email: input.email },
      { onConflict: "id" }
    );
  if (perr) return { ok: false, error: perr.message };
  return { ok: true };
}

export async function whoAmI() {
  return requireUser();
}
