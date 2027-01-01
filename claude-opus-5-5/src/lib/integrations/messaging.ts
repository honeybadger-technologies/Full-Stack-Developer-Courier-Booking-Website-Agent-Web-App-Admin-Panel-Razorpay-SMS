// SMS through MSG91's DLT flow API and email through Resend. Each returns a result, never throws.

export type SendResult =
  | { status: "sent"; ref: string }
  | { status: "skipped"; reason: string }
  | { status: "failed"; error: string };

async function post(url: string, headers: Record<string, string>, body: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { ok: res.ok, json };
}

/**
 * DLT rules require pre-approved templates, so each event maps to an MSG91 flow template whose
 * ##variables## are filled from `vars`.
 */
export async function sendSms(
  cfg: { authKey: string; templateId: string },
  mobile: string,
  vars: Record<string, string>,
): Promise<SendResult> {
  if (!cfg.authKey) return { status: "skipped", reason: "MSG91_AUTH_KEY not set" };
  if (!cfg.templateId) return { status: "skipped", reason: "no MSG91 template for this event" };
  try {
    const { ok, json } = await post(
      "https://control.msg91.com/api/v5/flow",
      { authkey: cfg.authKey, accept: "application/json" },
      { template_id: cfg.templateId, short_url: "0", recipients: [{ mobiles: mobile, ...vars }] },
    );
    if (!ok || json.type === "error") return { status: "failed", error: String(json.message ?? "MSG91 error") };
    return { status: "sent", ref: String(json.message ?? "") };
  } catch (e) {
    return { status: "failed", error: e instanceof Error ? e.message : "MSG91 request failed" };
  }
}

export async function sendEmail(
  cfg: { apiKey: string; from: string },
  to: string,
  subject: string,
  html: string,
  text: string,
): Promise<SendResult> {
  if (!cfg.apiKey || !cfg.from) return { status: "skipped", reason: "RESEND_API_KEY or EMAIL_FROM not set" };
  try {
    const { ok, json } = await post(
      "https://api.resend.com/emails",
      { Authorization: `Bearer ${cfg.apiKey}` },
      { from: cfg.from, to: [to], subject, html, text },
    );
    if (!ok) return { status: "failed", error: String(json.message ?? "Resend error") };
    return { status: "sent", ref: String(json.id ?? "") };
  } catch (e) {
    return { status: "failed", error: e instanceof Error ? e.message : "Resend request failed" };
  }
}
