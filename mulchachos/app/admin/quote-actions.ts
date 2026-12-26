"use server";

import { generateText } from "ai";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase-server";
import { QUOTE_MODEL, QUOTE_SYSTEM } from "@/lib/quote";

export interface QuoteDraft {
  ok: boolean;
  error?: string;
  subject?: string;
  body?: string;
  price?: number | null;
  check?: string;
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
    const { text } = await generateText({
      model: QUOTE_MODEL,
      system: QUOTE_SYSTEM,
      messages: [{ role: "user", content: `Write the quote.\n\n${facts}` }],
      maxOutputTokens: 900,
    });
    const m = text.match(/\{[\s\S]*\}/);
    if (!m) return { ok: false, error: "Claude's reply wasn't readable. Try again." };
    const j = JSON.parse(m[0]);
    if (typeof j.subject !== "string" || typeof j.body !== "string") return { ok: false, error: "Claude's reply was incomplete. Try again." };
    return {
      ok: true,
      subject: j.subject,
      body: j.body,
      price: typeof j.price === "number" ? j.price : null,
      check: typeof j.check === "string" ? j.check : undefined,
    };
  } catch (e) {
    console.error("quote draft failed:", e);
    return { ok: false, error: "Claude couldn't write this right now. Try again in a minute." };
  }
}

/** Put the quoted total on the job. */
export async function setJobPrice(jobId: string, customerId: string, price: number) {
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user || !Number.isFinite(price)) return;
  await sb.from("crm_jobs").update({ price }).eq("id", jobId);
  revalidatePath(`/admin/clients/${customerId}`);
}
