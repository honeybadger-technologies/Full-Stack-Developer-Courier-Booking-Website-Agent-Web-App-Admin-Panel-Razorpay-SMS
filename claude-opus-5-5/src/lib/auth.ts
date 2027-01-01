import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "./supabase/admin";
import { createSupabaseServer } from "./supabase/server";
import type { Profile, Role } from "./db/types";

/** The signed-in user's profile, verified with Supabase Auth (not just the cookie). */
export const getProfile = cache(async (): Promise<Profile | null> => {
  const supabase = await createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await db().from("profiles").select("*").eq("id", user.id).maybeSingle();
  return (data as Profile | null) ?? null;
});

export class AuthError extends Error {}

/** For server actions and route handlers: throws instead of redirecting. */
export async function assertRole(...roles: Role[]): Promise<Profile> {
  const profile = await getProfile();
  if (!profile || !profile.is_active) throw new AuthError("Not signed in");
  if (roles.length && !roles.includes(profile.role)) throw new AuthError("Not allowed");
  return profile;
}

/** For pages: sends the visitor to the right login page, or home if their role does not fit. */
export async function requireRole(roles: Role[], next: string): Promise<Profile> {
  const profile = await getProfile();
  const staffArea = roles.every((r) => r !== "customer");
  if (!profile) redirect(`${staffArea ? "/staff/login" : "/login"}?next=${encodeURIComponent(next)}`);
  if (!profile.is_active) redirect("/login?error=inactive");
  if (!roles.includes(profile.role)) redirect(homeFor(profile.role));
  return profile;
}

export function homeFor(role: Role): string {
  return role === "admin" ? "/admin" : role === "agent" ? "/agent" : "/account";
}
