// Environment access. Secrets are read only in server code; NEXT_PUBLIC_* values are safe for the browser.

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable ${name}`);
  return value;
}

export const publicEnv = {
  supabaseUrl: () => required("NEXT_PUBLIC_SUPABASE_URL"),
  supabaseAnonKey: () => required("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
  siteUrl: () => (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, ""),
  brandName: () => process.env.NEXT_PUBLIC_BRAND_NAME ?? "ParcelBridge",
};

export const serverEnv = {
  supabaseServiceRoleKey: () => required("SUPABASE_SERVICE_ROLE_KEY"),
  razorpayKeyId: () => required("RAZORPAY_KEY_ID"),
  razorpayKeySecret: () => required("RAZORPAY_KEY_SECRET"),
  razorpayWebhookSecret: () => required("RAZORPAY_WEBHOOK_SECRET"),
  msg91AuthKey: () => process.env.MSG91_AUTH_KEY ?? "",
  msg91Template: (event: string) => process.env[`MSG91_TEMPLATE_${event.toUpperCase()}`] ?? "",
  resendApiKey: () => process.env.RESEND_API_KEY ?? "",
  emailFrom: () => process.env.EMAIL_FROM ?? "",
  cronSecret: () => process.env.CRON_SECRET ?? "",
};

/**
 * Simulated payments for local demos without Razorpay keys. Refused in production builds (unless
 * ALLOW_MOCK_PAYMENTS=1 for a local `next start` demo) and always on Vercel production.
 */
export function isMockPayments(): boolean {
  if (process.env.PAYMENTS_MODE !== "mock") return false;
  if (process.env.VERCEL_ENV === "production" || (process.env.NODE_ENV === "production" && process.env.ALLOW_MOCK_PAYMENTS !== "1")) {
    throw new Error("PAYMENTS_MODE=mock is not allowed in production");
  }
  return true;
}
