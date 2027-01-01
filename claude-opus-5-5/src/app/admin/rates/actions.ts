"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertRole } from "@/lib/auth";
import { rupeesToPaise } from "@/lib/domain/format";
import { parseRatesWorkbook, type RateRow } from "@/lib/domain/rates-sheet";
import { getCountries, getServices } from "@/lib/services/catalogue";
import { db } from "@/lib/supabase/admin";

export type State = { ok?: boolean; error?: string; message?: string };

const settingsSchema = z.object({
  margin_flat_paise: z.number().int().min(0).max(10_000_000),
  margin_percent_bps: z.number().int().min(0).max(100000),
  gst_rate_bps: z.number().int().min(0).max(10000),
  overpayment_policy: z.enum(["credit", "refund"]),
  company_name: z.string().trim().max(200),
  company_gstin: z.string().trim().toUpperCase().regex(/^([0-9]{2}[A-Z0-9]{13})?$/, { error: "GSTIN must be 15 characters" }),
  company_address: z.string().trim().max(500),
  company_state_code: z.string().regex(/^\d{2}$/, { error: "State code is 2 digits" }),
  company_phone: z.string().trim().max(30),
  company_email: z.union([z.literal(""), z.email()]),
  sac_code: z.string().regex(/^\d{4,8}$/),
  invoice_prefix: z.string().trim().regex(/^[A-Z0-9-]{1,10}$/, { error: "Invoice prefix: up to 10 letters/digits" }),
  pickup_pincode_prefixes: z.array(z.string().regex(/^\d{1,6}$/)).min(1, { error: "Add at least one pincode prefix" }),
  pickup_cutoff_hour: z.number().int().min(0).max(23),
  tracking_url_template: z.url().refine((u) => u.startsWith("https://"), { error: "Tracking URL must be https" }),
});

const pct = (v: FormDataEntryValue | null) => Math.round(Number(v) * 100);

export async function saveSettings(_: State, form: FormData): Promise<State> {
  await assertRole("admin");
  const f = (k: string) => String(form.get(k) ?? "");
  const parsed = settingsSchema.safeParse({
    margin_flat_paise: rupeesToPaise(f("margin_flat") || "0") ?? -1,
    margin_percent_bps: pct(form.get("margin_percent")),
    gst_rate_bps: pct(form.get("gst_rate")),
    overpayment_policy: f("overpayment_policy"),
    company_name: f("company_name"),
    company_gstin: f("company_gstin"),
    company_address: f("company_address"),
    company_state_code: f("company_state_code"),
    company_phone: f("company_phone"),
    company_email: f("company_email"),
    sac_code: f("sac_code"),
    invoice_prefix: f("invoice_prefix"),
    pickup_pincode_prefixes: f("pickup_pincode_prefixes").split(/[\s,]+/).filter(Boolean),
    pickup_cutoff_hour: Number(f("pickup_cutoff_hour")),
    tracking_url_template: f("tracking_url_template"),
  });
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    return { error: `${i.path.join(".")}: ${i.message}` };
  }
  const { error } = await db().from("app_settings").update(parsed.data).eq("id", 1);
  if (error) return { error: "Could not save settings" };
  revalidatePath("/", "layout");
  return { ok: true, message: "Settings saved. New prices apply to new bookings." };
}

export async function saveService(_: State, form: FormData): Promise<State> {
  await assertRole("admin");
  const parsed = z
    .object({
      code: z.string().regex(/^[a-z0-9_]{2,32}$/),
      name: z.string().trim().min(1).max(60),
      description: z.string().trim().max(200),
      carrier_service: z.string().trim().max(100),
      transit_days: z.string().trim().max(60),
      sort: z.coerce.number().int().min(0).max(100),
      is_active: z.boolean(),
    })
    .safeParse({ ...Object.fromEntries(form), is_active: form.get("is_active") === "on" });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { error } = await db().from("services").upsert(parsed.data);
  if (error) return { error: "Could not save service" };
  revalidatePath("/admin/rates");
  return { ok: true, message: "Saved" };
}

export async function saveCountry(_: State, form: FormData): Promise<State> {
  await assertRole("admin");
  const parsed = z
    .object({ code: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/), name: z.string().trim().min(2).max(80), is_active: z.boolean() })
    .safeParse({ code: form.get("code"), name: form.get("name"), is_active: form.get("is_active") !== "false" });
  if (!parsed.success) return { error: "Enter a 2-letter ISO code and a name" };
  const { error } = await db().from("countries").upsert(parsed.data);
  if (error) return { error: "Could not save country" };
  revalidatePath("/admin/rates");
  return { ok: true, message: `${parsed.data.name} saved` };
}

async function replace(rows: RateRow[]): Promise<State> {
  const { data, error } = await db().rpc("replace_rates", { p_rows: rows });
  if (error) return { error: "Could not save the rates" };
  revalidatePath("/admin/rates");
  return { ok: true, message: `${data} rate slabs saved` };
}

export async function importRates(_: State, form: FormData): Promise<State> {
  await assertRole("admin");
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose an .xlsx file" };
  if (file.size > 5 * 1024 * 1024) return { error: "File must be under 5 MB" };
  const [countries, services] = await Promise.all([getCountries(true), getServices(true)]);
  const parsed = await parseRatesWorkbook(await file.arrayBuffer(), {
    countries: new Set(countries.map((c) => c.code)),
    services: new Set(services.map((s) => s.code)),
  });
  if (parsed.errors.length) return { error: parsed.errors.slice(0, 5).join("; ") };
  return replace(parsed.rows);
}

/** Saves the slab editor for one country and service. */
export async function saveSlabs(_: State, form: FormData): Promise<State> {
  await assertRole("admin");
  const country = String(form.get("country"));
  const service = String(form.get("service"));
  const weights = form.getAll("weight").map(String);
  const prices = form.getAll("price").map(String);
  const rows: RateRow[] = [];
  const seen = new Set<number>();
  for (let i = 0; i < weights.length; i++) {
    if (!weights[i] && !prices[i]) continue;
    const w = /^\d+$/.test(weights[i]) ? Number(weights[i]) : 0;
    const p = rupeesToPaise(prices[i]);
    if (!(w > 0) || p === null) return { error: `Line ${i + 1}: enter whole grams and a rupee price` };
    if (seen.has(w)) return { error: `Duplicate slab ${w} g` };
    seen.add(w);
    rows.push({ country_code: country, service_code: service, max_weight_g: w, price_paise: p });
  }
  if (!rows.length) return { error: "Add at least one slab" };
  return replace(rows);
}
