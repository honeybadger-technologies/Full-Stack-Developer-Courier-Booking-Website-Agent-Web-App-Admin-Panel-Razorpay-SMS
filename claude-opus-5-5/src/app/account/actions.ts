"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertRole } from "@/lib/auth";
import { db } from "@/lib/supabase/admin";
import { createSupabaseServer } from "@/lib/supabase/server";

export type FormState = { error?: string; message?: string };

const profileSchema = z.object({
  full_name: z.string().trim().min(2, { error: "Enter your name" }).max(100),
  phone: z.string().trim().regex(/^(\+?91[\s-]?|0)?[6-9]\d{4}\s?\d{5}$/, { error: "Enter a valid Indian mobile number" }),
  address1: z.string().trim().max(200),
  address2: z.string().trim().max(200),
  city: z.string().trim().max(100),
  state: z.string().trim().max(100),
  pincode: z.string().trim().regex(/^([1-9]\d{5})?$/, { error: "Enter a 6-digit pincode" }),
});

export async function updateProfile(_: FormState, form: FormData): Promise<FormState> {
  const profile = await assertRole("customer", "agent", "admin");
  const parsed = profileSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { error } = await db().from("profiles").update(parsed.data).eq("id", profile.id);
  if (error) return { error: "Could not save your profile" };
  revalidatePath("/account");
  return { message: "Saved" };
}

export async function updatePassword(_: FormState, form: FormData): Promise<FormState> {
  await assertRole();
  const password = String(form.get("password") ?? "");
  if (password.length < 8 || password.length > 72) return { error: "Password must be 8-72 characters" };
  if (password !== form.get("confirm")) return { error: "Passwords do not match" };
  const supabase = await createSupabaseServer();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: error.message };
  return { message: "Password updated" };
}
