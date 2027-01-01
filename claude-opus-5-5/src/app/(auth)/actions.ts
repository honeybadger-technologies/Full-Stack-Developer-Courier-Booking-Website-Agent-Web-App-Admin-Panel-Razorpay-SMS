"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { homeFor } from "@/lib/auth";
import { publicEnv } from "@/lib/env";
import { db } from "@/lib/supabase/admin";
import { createSupabaseServer } from "@/lib/supabase/server";

export type AuthState = { error?: string; message?: string };

/** Only same-site relative paths, so `next` cannot bounce a user to another domain. */
function safeNext(next: FormDataEntryValue | null): string | null {
  const s = typeof next === "string" ? next : "";
  return s.startsWith("/") && !s.startsWith("//") && !s.startsWith("/\\") ? s : null;
}

const credentials = z.object({
  email: z.email({ error: "Enter a valid email" }),
  password: z.string().min(8, { error: "Password must be at least 8 characters" }).max(72),
});

export async function signIn(_: AuthState, form: FormData): Promise<AuthState> {
  const parsed = credentials.safeParse({ email: form.get("email"), password: form.get("password") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createSupabaseServer();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error || !data.user) return { error: "Incorrect email or password" };
  const { data: profile } = await db().from("profiles").select("role, is_active").eq("id", data.user.id).single();
  if (!profile?.is_active) {
    await supabase.auth.signOut();
    return { error: "This account is disabled. Please contact support." };
  }
  redirect(safeNext(form.get("next")) ?? homeFor(profile.role));
}

const signUpSchema = credentials.extend({
  full_name: z.string().trim().min(2, { error: "Enter your name" }).max(100),
  phone: z.string().trim().regex(/^(\+?91[\s-]?|0)?[6-9]\d{4}\s?\d{5}$/, { error: "Enter a valid Indian mobile number" }),
});

export async function signUp(_: AuthState, form: FormData): Promise<AuthState> {
  const parsed = signUpSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { email, password, full_name, phone } = parsed.data;
  const supabase = await createSupabaseServer();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name, phone }, emailRedirectTo: `${publicEnv.siteUrl()}/auth/callback?next=/account` },
  });
  if (error) return { error: error.message };
  if (data.session) redirect(safeNext(form.get("next")) ?? "/account");
  return { message: "Check your email for a link to confirm your account." };
}

export async function requestPasswordReset(_: AuthState, form: FormData): Promise<AuthState> {
  const email = z.email().safeParse(form.get("email"));
  if (!email.success) return { error: "Enter a valid email" };
  const supabase = await createSupabaseServer();
  await supabase.auth.resetPasswordForEmail(email.data, {
    redirectTo: `${publicEnv.siteUrl()}/auth/callback?next=/account/password`,
  });
  // Same answer whether or not the account exists, so this cannot be used to probe emails.
  return { message: "If that email has an account, a reset link is on its way." };
}
