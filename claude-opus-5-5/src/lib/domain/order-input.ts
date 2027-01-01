import { z } from "zod";
import { PICKUP_SLOTS } from "./pickup";

export const CONTENTS_TYPES = {
  gift: "Gift",
  documents: "Documents",
  sample: "Commercial sample",
  merchandise: "Sale of goods",
  returned_goods: "Returned goods",
  other: "Other",
} as const;
export type ContentsType = keyof typeof CONTENTS_TYPES;

export const MAX_WEIGHT_G = 35000;
export const MAX_ITEMS = 10;

const text = (max: number) => z.string().trim().max(max);
const required = (label: string, max = 120) => text(max).min(1, { error: `${label} is required` });
const optionalEmail = z.union([z.literal(""), z.email({ error: "Enter a valid email" })]).default("");

export const itemSchema = z.object({
  description: required("Item description", 100),
  quantity: z.number().int().min(1).max(999),
  value_paise: z.number().int().min(0).max(100_000_000),
  hs_code: z
    .string()
    .trim()
    .regex(/^(\d{6,10})?$/, { error: "HS code is 6-10 digits" })
    .default(""),
});

export const parcelSchema = z.object({
  service_code: required("Service", 32),
  country_code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, { error: "Choose a destination country" }),
  receiver_name: required("Receiver name", 100),
  receiver_phone: text(25).default(""),
  receiver_email: optionalEmail,
  receiver_address1: required("Receiver address", 200),
  receiver_address2: text(200).default(""),
  receiver_city: required("Receiver city", 100),
  receiver_state: text(100).default(""),
  receiver_postcode: text(20).default(""),
  contents_type: z.enum(Object.keys(CONTENTS_TYPES) as [ContentsType, ...ContentsType[]]),
  items: z.array(itemSchema).min(1, { error: "Add at least one item" }).max(MAX_ITEMS),
  declared_weight_g: z
    .number({ error: "Weight is required" })
    .int()
    .min(1, { error: "Weight must be at least 1 g" })
    .max(MAX_WEIGHT_G, { error: `Maximum weight is ${MAX_WEIGHT_G / 1000} kg` }),
  length_cm: z.number().int().min(1).max(300).nullable().default(null),
  width_cm: z.number().int().min(1).max(300).nullable().default(null),
  height_cm: z.number().int().min(1).max(300).nullable().default(null),
});

export const senderSchema = z.object({
  sender_name: required("Sender name", 100),
  sender_phone: text(25).regex(/^(\+?91[\s-]?|0)?[6-9]\d{4}\s?\d{5}$/, {
    error: "Enter a valid Indian mobile number",
  }),
  sender_email: optionalEmail,
  sender_address1: required("Pickup address", 200),
  sender_address2: text(200).default(""),
  sender_city: required("City", 100),
  sender_state: required("State", 100),
  sender_pincode: z.string().trim().regex(/^[1-9]\d{5}$/, { error: "Enter a 6-digit pincode" }),
});

export const pickupSchema = z.object({
  pickup_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: "Choose a pickup date" }),
  pickup_slot: z.enum(Object.keys(PICKUP_SLOTS) as [keyof typeof PICKUP_SLOTS]),
});

export const bookingSchema = z.object({
  sender: senderSchema,
  pickup: pickupSchema,
  parcels: z.array(parcelSchema).min(1).max(500),
  use_credit: z.boolean().default(true),
});

export type ParcelInput = z.infer<typeof parcelSchema>;
export type SenderInput = z.infer<typeof senderSchema>;
export type PickupInput = z.infer<typeof pickupSchema>;
export type BookingInput = z.infer<typeof bookingSchema>;

export function declaredValue(items: { quantity: number; value_paise: number }[]): number {
  return items.reduce((sum, i) => sum + i.quantity * i.value_paise, 0);
}

/** First validation message per field path, for showing next to form fields. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".");
    out[key] ??= issue.message;
  }
  return out;
}
