// Environment configuration, validated once at the boundary. A missing or malformed secret is
// a loud failure at boot, not a silent misbehaviour mid-flow. Secrets are read from the
// environment only — never from code or a committed file.

export type AdapterMode = "live" | "test" | "mock";

export interface AppConfig {
  // Supabase
  supabaseUrl: string;
  supabaseAnonKey: string;
  supabaseServiceRoleKey: string;
  // Razorpay
  razorpayKeyId: string;
  razorpayKeySecret: string;
  razorpayWebhookSecret: string;
  // MSG91
  msg91ApiKey: string;
  msg91Entity: string;
  // Email
  smtpUrl: string;
  emailFrom: string;
  // Brand / behaviour
  trackUrl: string;
  brandName: string;
  gstRateBps: number;
  supportPhone: string;
  supportEmail: string;
  // Which mode each external integration runs in. `mock` needs no third-party account.
  razorpayMode: AdapterMode;
  notifyMode: AdapterMode;
  indiaPostMode: AdapterMode;
}

function req(name: string, v: string | undefined): string {
  if (v === undefined || v === "") {
    throw new Error(`missing required env var ${name}`);
  }
  return v;
}

function mode(name: string, v: string | undefined, fallback: AdapterMode): AdapterMode {
  const m = (v ?? fallback) as AdapterMode;
  if (m !== "live" && m !== "test" && m !== "mock") {
    throw new Error(`${name} must be live|test|mock, got ${m}`);
  }
  return m;
}

// Build the config from the current process env. Call it in a server context only — it reads
// secrets that must never reach the browser.
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  return {
    supabaseUrl: req("NEXT_PUBLIC_SUPABASE_URL", env.NEXT_PUBLIC_SUPABASE_URL),
    supabaseAnonKey: req("NEXT_PUBLIC_SUPABASE_ANON_KEY", env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
    supabaseServiceRoleKey: req("SUPABASE_SERVICE_ROLE_KEY", env.SUPABASE_SERVICE_ROLE_KEY),
    razorpayKeyId: env.RAZORPAY_MODE === "mock" ? "mock" : req("RAZORPAY_KEY_ID", env.RAZORPAY_KEY_ID),
    razorpayKeySecret: env.RAZORPAY_MODE === "mock" ? "mock" : req("RAZORPAY_KEY_SECRET", env.RAZORPAY_KEY_SECRET),
    razorpayWebhookSecret: env.RAZORPAY_MODE === "mock" ? "mock-webhook" : req("RAZORPAY_WEBHOOK_SECRET", env.RAZORPAY_WEBHOOK_SECRET),
    msg91ApiKey: env.NOTIFY_MODE === "mock" ? "mock" : req("MSG91_API_KEY", env.MSG91_API_KEY),
    msg91Entity: env.MSG91_ENTITY ?? "BRAND",
    smtpUrl: env.NOTIFY_MODE === "mock" ? "mock" : req("SMTP_URL", env.SMTP_URL),
    emailFrom: env.EMAIL_FROM ?? "Brand Courier <no-reply@brand.example>",
    trackUrl: req("NEXT_PUBLIC_TRACK_URL", env.NEXT_PUBLIC_TRACK_URL),
    brandName: env.BRAND_NAME ?? "Brand Courier",
    gstRateBps: env.GST_RATE_BPS ? Number(env.GST_RATE_BPS) : 1800,
    supportPhone: env.SUPPORT_PHONE ?? "+910000000000",
    supportEmail: env.SUPPORT_EMAIL ?? "no-reply@brand.example",
    razorpayMode: mode("RAZORPAY_MODE", env.RAZORPAY_MODE, "live"),
    notifyMode: mode("NOTIFY_MODE", env.NOTIFY_MODE, "live"),
    indiaPostMode: mode("INDIA_POST_MODE", env.INDIA_POST_MODE, "live")
  };
}
