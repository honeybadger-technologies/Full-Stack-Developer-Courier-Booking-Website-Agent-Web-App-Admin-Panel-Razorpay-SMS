// The database row shapes, mirroring db/migrations/0001_init.sql. Kept as plain interfaces
// (not generated from the Postgres types) so the repo and the tests do not depend on a live
// Supabase instance; the field names and JSON shapes are the contract between app and schema.

import type { Paise } from "../money/money";
import type { ParcelStatus } from "../status/machine";
import type { Reconciliation } from "../recalc/reconcile";
import type {
  Role,
  Receiver,
  Pickup,
  PaymentKind,
  PaymentSource
} from "../domain/model";

export interface ProfileRow {
  id: string;
  role: Role;
  name: string;
  phone: string | null;
  email: string | null;
  created_at: string;
}

export interface OrderRow {
  id: string;
  ref: string;
  customer_id: string;
  status: ParcelStatus;
  pickup: (Pickup & { agentId: string }) | null;
  created_at: string;
  updated_at: string;
}

export interface ParcelRow {
  id: string;
  order_id: string;
  ref: string;
  receiver: Receiver;
  destination_country: string;
  declared_weight_kg: string; // numeric comes back as a string
  actual_weight_kg: string | null;
  photo_url: string | null;
  contents: string;
  customs_value_paise: Paise | null;
  status: ParcelStatus;
  india_post_tracking_number: string | null;
  quote: { basePaise: Paise; marginPaise: Paise; totalPaise: Paise };
  balance: Reconciliation | null;
  created_at: string;
}

export interface PaymentRow {
  id: string;
  order_id: string;
  parcel_id: string | null;
  amount_paise: Paise;
  status: "pending" | "paid" | "refunded";
  source: PaymentSource;
  kind: PaymentKind;
  gateway_payment_id: string | null;
  created_at: string;
}

export interface NotificationRow {
  id: string;
  parcel_id: string | null;
  event: string;
  channel: "sms" | "email";
  dedupe_key: string;
  status: "sent" | "failed" | "dead";
  provider_id: string | null;
  created_at: string;
}

export interface RateSlabRow {
  country_code: string;
  up_to_kg: string;
  rate_paise: Paise;
}

export interface RateConfigRow {
  id: 1;
  margin_mode: "flat" | "percent";
  amount_paise: Paise | null;
  bps: number | null;
  per_country: Record<string, { mode: "flat" | "percent"; amountPaise?: Paise; bps?: number }> | null;
  currency: string;
  updated_at: string;
}

// A single source of truth for the camelCase <-> snake_case mapping between the domain model
// (what the service speaks) and the rows (what Postgres speaks).
export interface Db {
  profiles: ProfileRow;
  orders: OrderRow;
  parcels: ParcelRow;
  payments: PaymentRow;
  notifications: NotificationRow;
  rate_slabs: RateSlabRow;
  rate_config: RateConfigRow;
}
