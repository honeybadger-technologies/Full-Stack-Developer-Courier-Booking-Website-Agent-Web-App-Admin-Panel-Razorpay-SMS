import "server-only";
import { db } from "../supabase/admin";
import type { Profile } from "../db/types";

export async function creditBalance(customerId: string): Promise<number> {
  const { data } = await db().from("customer_credit").select("balance_paise").eq("customer_id", customerId).maybeSingle();
  return (data?.balance_paise as number | undefined) ?? 0;
}

export function senderDefaults(p: Profile) {
  return {
    sender_name: p.full_name,
    sender_phone: p.phone,
    sender_email: p.email,
    sender_address1: p.address1,
    sender_address2: p.address2,
    sender_city: p.city,
    sender_state: p.state,
    sender_pincode: p.pincode,
  };
}
