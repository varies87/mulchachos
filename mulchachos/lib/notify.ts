import { BILLING } from "./pricing";
// Emails you when someone sends a request or a question. Uses Resend, which is
// already set up for this domain (the resend._domainkey and send records in
// your DNS). Set three environment variables in Vercel:
//
//   RESEND_API_KEY  — from resend.com/api-keys
//   NOTIFY_EMAIL    — where alerts land (your Gmail address)
//   NOTIFY_FROM     — a from address on your verified Resend domain, e.g.
//                     "Mulchachos <requests@prestonhollowmulchachos.com>"
//
// Notifications are best-effort. If the email fails, the request is still saved
// to the database, so a customer never sees an error because of a mail hiccup.

interface Send {
  /** One address, or several separated by commas. */
  to: string;
  subject: string;
  html: string;
  replyTo?: string;
}

/** Core Resend call. Best-effort: never throws into the caller. */
async function sendResend({ to, subject, html, replyTo }: Send): Promise<void> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.NOTIFY_FROM;

  if (!key || !from) {
    console.warn("email skipped: set RESEND_API_KEY and NOTIFY_FROM.");
    return;
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: to.split(",").map((v) => v.trim()).filter(Boolean),
        subject,
        html,
        ...(replyTo ? { reply_to: replyTo } : {}),
      }),
    });
    if (!res.ok) {
      console.error("Resend returned", res.status, await res.text());
    }
  } catch (err) {
    console.error("email failed:", err);
  }
}

interface Notice {
  subject: string;
  html: string;
  replyTo?: string;
}

/** Email you (the owner) at NOTIFY_EMAIL. Add a second address there, after a comma, for whoever covers while you're away. */
export async function notifyOwner({ subject, html, replyTo }: Notice): Promise<void> {
  const to = process.env.NOTIFY_EMAIL;
  if (!to) {
    console.warn("notifyOwner skipped: set NOTIFY_EMAIL.");
    return;
  }
  await sendResend({ to, subject, html, replyTo });
}

/**
 * Send the customer a friendly confirmation that their request came through,
 * with the estimate they saw. Replies route back to your Gmail.
 */
export async function confirmToCustomer(opts: {
  to: string;
  name: string;
  estimateLine?: string | null;
  billing?: string | null;
  siteVisit?: boolean;
}): Promise<void> {
  const first = opts.name.trim().split(/\s+/)[0] || "there";
  const owner = process.env.NOTIFY_EMAIL;

  const html = `
    <div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;color:#453738;">
      <p style="font-size:16px;">Hi ${esc(first)},</p>
      <p style="font-size:16px;line-height:1.5;">
        ${opts.siteVisit
          ? "Thanks for reaching out to Preston Hollow Mulchachos. We have your request for a free on-site estimate, and we'll text you to set a time for a Mulchacho to come out. Nothing is booked or charged yet."
          : "Thanks for reaching out to Preston Hollow Mulchachos. We have your request and we'll call or text shortly to confirm the material and pick a delivery morning. Nothing is booked or charged yet."}
      </p>
      ${
        opts.estimateLine
          ? `<p style="font-size:16px;background:#EDE4D8;border-radius:8px;padding:12px 16px;">
               <strong>Your estimate:</strong> ${esc(opts.estimateLine)}<br/>
               <span style="color:#6F5D5E;font-size:14px;">${esc(opts.billing ?? BILLING.both)}</span>
             </p>`
          : ""
      }
      <p style="font-size:16px;line-height:1.5;">
        Questions in the meantime? Just reply to this email or call
        <a href="tel:214-708-7503" style="color:#B7655D;">214-708-7503</a>.
      </p>
      <p style="font-size:16px;">— Preston Hollow Mulchachos</p>
    </div>`;

  await sendResend({
    to: opts.to,
    subject: "We got your request — Preston Hollow Mulchachos",
    html,
    replyTo: owner?.split(",")[0].trim() || undefined,
  });
}

/** Escape user text before putting it in an HTML email. */
export function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function looksLikeEmail(s: string): boolean {
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s.trim());
}

/** One label/value row for the little summary table in the email. */
export function row(label: string, value?: string | number | null): string {
  if (value === null || value === undefined || value === "") return "";
  return `<tr><td style="padding:6px 16px 6px 0;color:#8A7878;white-space:nowrap;vertical-align:top;">${esc(label)}</td><td style="padding:6px 0;color:#453738;">${esc(String(value))}</td></tr>`;
}


/**
 * Send a quote (or any message) to a customer from Harrison's own address.
 * Unlike the best-effort notices above, this reports success so the admin can
 * tell whether it went. Env (all optional, with these defaults):
 *   QUOTE_FROM      "Harrison at Preston Hollow Mulchachos <harrison@prestonhollowmulchachos.com>"
 *   QUOTE_REPLY_TO  where customer replies land (defaults to Harrison's Gmail, 27harth@gmail.com)
 * A copy goes to NOTIFY_EMAIL so you can see exactly what was sent.
 */
export async function sendFromHarrison(opts: {
  to: string;
  subject: string;
  text: string;
  link?: { label: string; url: string }; // a button under the message
}): Promise<{ ok: boolean; error?: string }> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { ok: false, error: "RESEND_API_KEY is not set in Vercel." };
  const from =
    process.env.QUOTE_FROM ||
    "Harrison at Preston Hollow Mulchachos <harrison@prestonhollowmulchachos.com>";
  const replyTo = process.env.QUOTE_REPLY_TO || "27harth@gmail.com";
  const bcc = process.env.NOTIFY_EMAIL || undefined;
  const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const html = `<div style="max-width:560px;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.6;color:#2b2323">
<div style="border-top:4px solid #b7655d;padding-top:16px"><img src="https://www.prestonhollowmulchachos.com/logo-email.png" alt="Preston Hollow Mulchachos" width="110" style="display:block;border:0"></div>
<div style="white-space:pre-wrap;margin-top:18px">${esc(opts.text)}</div>
${opts.link ? `<div style="margin-top:22px"><a href="${esc(opts.link.url)}" style="display:inline-block;background:#b7655d;color:#ffffff;text-decoration:none;font-weight:600;padding:13px 24px;border-radius:999px">${esc(opts.link.label)}</a></div>` : ""}
<div style="margin-top:22px;padding-top:12px;border-top:1px solid #e5dcd8;font-size:12px;color:#8a5a54">Preston Hollow Mulchachos &middot; 214-708-7503 &middot; prestonhollowmulchachos.com</div>
</div>`;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: [opts.to],
        subject: opts.subject,
        html,
        text: opts.link ? `${opts.text}\n\n${opts.link.label}: ${opts.link.url}` : opts.text,
        ...(replyTo ? { reply_to: replyTo } : {}),
        ...(bcc ? { bcc: [bcc.split(",")[0].trim()] } : {}),
      }),
    });
    if (!res.ok) return { ok: false, error: `Resend said ${res.status}: ${(await res.text()).slice(0, 200)}` };
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Send failed" };
  }
}
