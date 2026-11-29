// seed-demo.ts — provision the demo principals (a customer, an agent, an admin) against a LIVE
// Supabase, so the web flows can be clicked through. Dev-only: it needs NEXT_PUBLIC_SUPABASE_URL,
// SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY set. It does NOT seed the rate table — that
// lives in db/seeds/seed.sql, applied by `supabase db reset`. Run after `db:push`:
//
//   supabase db push && node --import tsx scripts/seed-demo.ts
//
// Idempotent: a re-run upserts the same users and profiles.

import { serviceClient, browserClient } from "../lib/db/supabase";
import { loadConfig } from "../lib/config/env";

const DEMO_USERS: {
  email: string;
  password: string;
  role: "customer" | "agent" | "admin";
  name: string;
  phone: string;
}[] = [
  { email: "customer@brand.example", password: "Password1!", role: "customer", name: "Anita", phone: "+919876500001" },
  { email: "agent@brand.example", password: "Password1!", role: "agent", name: "Ramesh", phone: "+919876500002" },
  { email: "admin@brand.example", password: "Password1!", role: "admin", name: "Ops Admin", phone: "+919876500003" }
];

async function main() {
  loadConfig(); // fail fast if env is missing
  const client = serviceClient();

  // A public storage bucket for the agent's parcel photos. Best-effort: ignore "already exists".
  const bucket = await client.storage.createBucket("parcels", { public: true });
  if (bucket.error && !/exists/i.test(bucket.error.message)) throw new Error(`createBucket: ${bucket.error.message}`);

  for (const u of DEMO_USERS) {
    // Idempotent: check the profiles table first (this Supabase version has no getUserByEmail),
    // and only create the auth user when the role has not been provisioned.
    const { data: existing } = await client.from("profiles").select("id").eq("email", u.email).maybeSingle();
    let userId = existing?.id;
    if (!userId) {
      const { data: created, error: cerr } = await client.auth.admin.createUser({
        email: u.email,
        password: u.password,
        email_confirm: true
      });
      if (cerr) throw new Error(`createUser ${u.email}: ${cerr.message}`);
      userId = created.user.id;
    }
    // The profile carries the role RLS reads.
    const { error: perr } = await client
      .from("profiles")
      .upsert(
        { id: userId, role: u.role, name: u.name, phone: u.phone, email: u.email },
        { onConflict: "id" }
      );
    if (perr) throw new Error(`upsert profile ${u.email}: ${perr.message}`);
    console.log(`provisioned ${u.role}: ${u.email} (id ${userId})`);
  }

  void browserClient; // the browser client is used by the UI, not the seeder
  console.log("demo principals provisioned. Sign in at /login, /agent/login, /admin/login.");
}

main().catch((e) => {
  console.error("seed-demo failed:", e);
  process.exit(1);
});
