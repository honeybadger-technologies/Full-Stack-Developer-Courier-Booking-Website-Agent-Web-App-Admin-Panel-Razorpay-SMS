// Row shapes for the tables in supabase/migrations. Keep in step with the schema.
import type { DocItem } from "../pdf/common";

export type Role = "customer" | "agent" | "admin";

export type OrderStatus =
  | "pending_payment"
  | "booked"
  | "picked_up"
  | "at_office"
  | "shipped"
  | "delivered"
  | "cancelled";

export type Profile = {
  id: string;
  role: Role;
  full_name: string;
  phone: string;
  email: string;
  address1: string;
  address2: string;
  city: string;
  state: string;
  pincode: string;
  is_active: boolean;
  created_at: string;
};

export type Settings = {
  margin_flat_paise: number;
  margin_percent_bps: number;
  gst_rate_bps: number;
  overpayment_policy: "credit" | "refund";
  company_name: string;
  company_gstin: string;
  company_address: string;
  company_state_code: string;
  company_phone: string;
  company_email: string;
  sac_code: string;
  invoice_prefix: string;
  pickup_pincode_prefixes: string[];
  pickup_cutoff_hour: number;
  tracking_url_template: string;
};

export type Country = { code: string; name: string; is_active: boolean };

export type Service = {
  code: string;
  name: string;
  description: string;
  carrier_service: string;
  transit_days: string;
  sort: number;
  is_active: boolean;
};

export type Order = {
  id: string;
  code: string;
  customer_id: string;
  batch_id: string | null;
  status: OrderStatus;
  service_code: string;
  country_code: string;
  sender_name: string;
  sender_phone: string;
  sender_email: string;
  sender_address1: string;
  sender_address2: string;
  sender_city: string;
  sender_state: string;
  sender_pincode: string;
  receiver_name: string;
  receiver_phone: string;
  receiver_email: string;
  receiver_address1: string;
  receiver_address2: string;
  receiver_city: string;
  receiver_state: string;
  receiver_postcode: string;
  contents_type: string;
  items: DocItem[];
  declared_value_paise: number;
  declared_weight_g: number;
  actual_weight_g: number | null;
  length_cm: number | null;
  width_cm: number | null;
  height_cm: number | null;
  pickup_date: string;
  pickup_slot: "morning" | "afternoon" | "evening";
  agent_id: string | null;
  photo_path: string | null;
  base_rate_paise: number;
  margin_paise: number;
  gst_paise: number;
  total_paise: number;
  tracking_number: string | null;
  invoice_no: string | null;
  invoice_date: string | null;
  created_at: string;
  updated_at: string;
  booked_at: string | null;
  picked_up_at: string | null;
  handed_over_at: string | null;
  shipped_at: string | null;
  delivered_at: string | null;
};

export type OrderEvent = {
  id: number;
  order_id: string;
  status: OrderStatus | null;
  note: string;
  actor_id: string | null;
  created_at: string;
};

export type Payment = {
  id: string;
  customer_id: string;
  kind: "booking" | "balance" | "refund";
  method: "razorpay" | "bank_transfer" | "cash" | "credit";
  status: "created" | "paid" | "failed" | "cancelled";
  amount_paise: number;
  currency: string;
  razorpay_order_id: string | null;
  razorpay_payment_id: string | null;
  razorpay_payment_link_id: string | null;
  razorpay_refund_id: string | null;
  payment_link_url: string | null;
  refund_of: string | null;
  reference: string;
  note: string;
  recorded_by: string | null;
  created_at: string;
  paid_at: string | null;
};

export type NotificationRow = {
  id: number;
  order_id: string | null;
  channel: "sms" | "email";
  event: string;
  recipient: string;
  status: "sent" | "failed" | "skipped";
  provider_ref: string;
  error: string;
  created_at: string;
};
