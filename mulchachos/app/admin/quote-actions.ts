"use server";

import { generateText } from "ai";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase-server";
import { QUOTE_MODEL, quoteSystem } from "@/lib/quote";
import { priceList } from "@/lib/prices";
import { lineAmount, openQuote, quoteUrl, storeQuote, type QuoteItem } from "@/lib/quote-store";

export interface QuoteDraft {
  ok: boolean;
  error?: string;
  subject?: string;
  body?: string;
  price?: number | null;
  check?: string;
  title?: string;
  intro?: string;
  items?: QuoteItem[];
  notes?: string;
}

/** Save the notes, then have Claude write the quote email for this job. */
export async function draftQuote(jobId: string, notes: string): Promise<QuoteDraft> {
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return { ok: false, error: "Sign in again." };
  if (!(await sb.rpc("is_admin")).data) return { ok: false, error: "This account can't do that." };

  const { data: job } = await sb.from("crm_jobs").select("*").eq("id", jobId).maybeSingle();
  if (!job) return { ok: false, error: "Job not found." };
  const { data: cu } = await sb.from("crm_customers").select("*").eq("id", job.customer_id).maybeSingle();
  if (!cu) return { ok: false, error: "Customer not found." };

  await sb.from("crm_jobs").update({ quote_notes: notes.trim() || null }).eq("id", jobId);
  revalidatePath(`/admin/clients/${cu.id}`);

  const facts = [
    `Customer: ${cu.name}`,
    `Address: ${cu.address ?? "not on file"} ${cu.zip ?? ""}`,
    `Customer notes: ${cu.notes ?? "none"}`,
    `Preferences: ${cu.preferences ?? "none"}`,
    `Mentioned wanting later: ${cu.future_projects ?? "nothing"}`,
    `Job material: ${job.material ?? "not set"}`,
    `Job detail: ${job.detail ?? "none"}`,
    `Quantity on job: ${job.qty ?? "not set"}`,
    `Price already on job: ${job.price != null ? "$" + job.price : "not set"}`,
    `Harrison's notes for this quote:\n${notes.trim() || "(none, use the job details above)"}`,
  ].join("\n");

  const system = quoteSystem(await priceList());
  try {
    let j: Record<string, unknown> | null = null;
    let seen = "";
    for (let attempt = 0; attempt < 2 && !j; attempt++) {
      const { text, finishReason } = await generateText({
        model: QUOTE_MODEL,
        system,
        messages: [
          {
            role: "user",
            content: `Write the quote.${attempt ? " Reply with the JSON object only, starting with { and ending with }." : ""}\n\n${facts}`,
          },
        ],
        maxOutputTokens: 3000,
      });
      seen = `(${finishReason}) ${text.trim().slice(0, 160) || "empty reply"}`;
      const m = text.match(/\{[\s\S]*\}/);
      if (!m) { console.error("quote draft unreadable:", finishReason, JSON.stringify(text).slice(0, 600)); continue; }
      try { j = JSON.parse(m[0]); } catch { console.error("quote draft bad JSON:", finishReason, m[0].slice(0, 600)); }
    }
    if (!j) return { ok: false, error: `Claude's reply wasn't readable. It sent: ${seen}` };
    if (typeof j.subject !== "string" || typeof j.body !== "string") return { ok: false, error: "Claude's reply was incomplete. Try again." };
    const num = (v: unknown) => (v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
    const items: QuoteItem[] = Array.isArray(j.items)
      ? (j.items as Record<string, unknown>[])
          .filter((i) => typeof i?.description === "string" && Number.isFinite(Number(i?.amount)))
          .map((i) => {
            const it: QuoteItem = {
              description: String(i.description),
              amount: Number(i.amount),
              qty: num(i.qty),
              unit: typeof i.unit === "string" && i.unit.trim() ? i.unit.trim() : null,
              unitPrice: num(i.unit_price ?? i.unitPrice),
            };
            return { ...it, amount: lineAmount(it) };
          })
      : [];
    return {
      ok: true,
      subject: j.subject,
      body: j.body,
      items,
      title: typeof j.title === "string" ? j.title : "",
      intro: typeof j.intro === "string" ? j.intro : "",
      notes: typeof j.notes === "string" ? j.notes : "",
      price: items.length ? items.reduce((s, i) => s + i.amount, 0) : null,
      check: typeof j.check === "string" ? j.check : undefined,
    };
  } catch (e) {
    console.error("quote draft failed:", e);
    return { ok: false, error: "Claude couldn't write this right now. Try again in a minute." };
  }
}

/** Save the quote being worked on, as Harrison types, so a closed app loses nothing. */
export async function saveQuoteDraft(jobId: string, draft: unknown): Promise<void> {
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return;
  await sb.from("crm_jobs").update({ quote_draft: draft ?? null }).eq("id", jobId);
}

/** Put the quoted total on the job. */
export async function setJobPrice(jobId: string, customerId: string, price: number) {
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user || !Number.isFinite(price)) return;
  await sb.from("crm_jobs").update({ price }).eq("id", jobId);
  revalidatePath(`/admin/clients/${customerId}`);
}


/** Save the quote and return the link the customer will open. */
export async function saveQuote(input: {
  customerId: string;
  jobId: string;
  title?: string;
  intro: string;
  items: QuoteItem[];
  notes: string;
}): Promise<{ ok: boolean; error?: string; url?: string; path?: string; logId?: string }> {
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return { ok: false, error: "Sign in again." };
  if (!(await sb.rpc("is_admin")).data) return { ok: false, error: "This account can't do that." };
  const r = await storeQuote(sb, input);
  if ("error" in r) return { ok: false, error: r.error };
  await openQuote(sb, input.jobId, r.total);
  revalidatePath(`/admin/clients/${input.customerId}`);
  revalidatePath("/admin/quotes");
  return { ok: true, url: quoteUrl(r.key), path: `/quote/${r.key}`, logId: r.id };
}

/** Note that a saved quote was texted to the customer. */
export async function markQuoteTexted(logId: string, customerId: string) {
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return;
  await sb.from("crm_quotes").update({ via: "text" }).eq("id", logId);
  revalidatePath(`/admin/clients/${customerId}`);
  revalidatePath("/admin/quotes");
}
