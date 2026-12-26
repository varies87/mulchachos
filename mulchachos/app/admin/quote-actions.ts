"use server";

import { generateText } from "ai";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase-server";
import { QUOTE_MODEL, QUOTE_SYSTEM } from "@/lib/quote";
import { buildQuotePdf, quoteFileName, lineAmount, type QuoteItem } from "@/lib/quote-pdf";
import { todayDallas } from "@/lib/tracker";
import { archiveQuote, signedQuoteUrl } from "@/lib/quote-store";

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

  try {
    let j: Record<string, unknown> | null = null;
    let seen = "";
    for (let attempt = 0; attempt < 2 && !j; attempt++) {
      const { text, finishReason } = await generateText({
        model: QUOTE_MODEL,
        system: QUOTE_SYSTEM,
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


const dateLabel = () =>
  new Date(todayDallas() + "T12:00:00Z").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

/** Build the PDF the customer will get, so Harrison can look at it first. Returns base64. */
export async function previewQuotePdf(input: {
  customerId: string;
  title?: string;
  intro: string;
  items: QuoteItem[];
  notes: string;
}): Promise<{ ok: boolean; error?: string; base64?: string; fileName?: string }> {
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return { ok: false, error: "Sign in again." };
  const { data: cu } = await sb.from("crm_customers").select("name,address,zip").eq("id", input.customerId).maybeSingle();
  if (!cu) return { ok: false, error: "Customer not found." };
  const items = input.items.filter((i) => i.description.trim());
  if (!items.length) return { ok: false, error: "Add at least one line item first." };
  const bytes = await buildQuotePdf({
    customerName: cu.name,
    address: cu.address ? `${cu.address}${cu.zip ? " " + cu.zip : ""}` : null,
    dateLabel: dateLabel(),
    title: input.title,
    intro: input.intro,
    items,
    notes: input.notes,
  });
  return { ok: true, base64: Buffer.from(bytes).toString("base64"), fileName: quoteFileName(cu.name, input.title, items[0]?.description) };
}


/** Build the PDF, keep a copy in the quote log, and return a link Harrison can text or share. */
export async function saveQuote(input: {
  customerId: string;
  jobId: string;
  title?: string;
  intro: string;
  items: QuoteItem[];
  notes: string;
}): Promise<{ ok: boolean; error?: string; url?: string; logId?: string; fileName?: string }> {
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return { ok: false, error: "Sign in again." };
  const { data: cu } = await sb.from("crm_customers").select("name,address,zip").eq("id", input.customerId).maybeSingle();
  if (!cu) return { ok: false, error: "Customer not found." };
  const items = input.items.filter((i) => i.description.trim());
  if (!items.length) return { ok: false, error: "Add at least one line item first." };
  const bytes = await buildQuotePdf({
    customerName: cu.name,
    address: cu.address ? `${cu.address}${cu.zip ? " " + cu.zip : ""}` : null,
    dateLabel: dateLabel(),
    title: input.title,
    intro: input.intro,
    items,
    notes: input.notes,
  });
  const total = items.reduce((t, i) => t + lineAmount(i), 0);
  const r = await archiveQuote(sb, {
    customerId: input.customerId,
    jobId: input.jobId,
    items,
    total,
    intro: input.intro,
    notes: input.notes,
    via: "saved",
    bytes,
  });
  if (!r.path) return { ok: false, error: "Couldn't store the PDF: " + (r.error ?? "unknown error") };
  const url = await signedQuoteUrl(sb, r.path);
  revalidatePath(`/admin/clients/${input.customerId}`);
  revalidatePath("/admin/quotes");
  return { ok: true, url: url ?? undefined, logId: r.id ?? undefined, fileName: quoteFileName(cu.name, input.title, items[0]?.description) };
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
