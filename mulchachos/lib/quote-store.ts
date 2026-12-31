import type { supabaseServer } from "@/lib/supabase-server";
import { nowDallas, todayDallas } from "@/lib/tracker";

type Sb = Awaited<ReturnType<typeof supabaseServer>>;

export interface QuoteItem {
  description: string;
  amount: number;
  qty?: number | null; // e.g. 3.75
  unit?: string | null; // e.g. "cu yd", "bags", "sq ft"
  unitPrice?: number | null; // price per unit, installed
}

/** Amount for a line: qty x unit price when both are given, otherwise the typed amount. */
export const lineAmount = (i: QuoteItem) =>
  i.qty != null && i.unitPrice != null && i.qty > 0 && i.unitPrice > 0
    ? Math.round(i.qty * i.unitPrice * 100) / 100
    : i.amount;

export const quoteUrl = (key: string) => `https://www.prestonhollowmulchachos.com/quote/${key}`;

/**
 * Save the quote the customer will open. Until it has been sent, saving again
 * updates the same one. Once it has gone out it never changes: a new save makes
 * a new quote with its own link.
 */
export async function storeQuote(
  sb: Sb,
  q: { customerId: string; jobId: string; title?: string; intro?: string; notes?: string; items: QuoteItem[] },
): Promise<{ id: string; key: string; total: number } | { error: string }> {
  const items = q.items.filter((i) => i.description.trim() && Number.isFinite(lineAmount(i)));
  if (!items.length) return { error: "Add at least one line item first." };
  const total = Math.round(items.reduce((t, i) => t + lineAmount(i), 0) * 100) / 100;
  const row = {
    customer_id: q.customerId, job_id: q.jobId, total, items, via: "saved",
    title: q.title?.trim() || null, intro: q.intro?.trim() || null, notes: q.notes?.trim() || null,
  };
  const { data: last } = await sb.from("crm_quotes").select("*").eq("job_id", q.jobId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  const { data, error } = last?.via === "saved" && !last.accepted_at
    ? await sb.from("crm_quotes").update({ ...row, created_at: new Date().toISOString() }).eq("id", last.id).select("id,key").single()
    : await sb.from("crm_quotes").insert(row).select("id,key").single();
  if (error || !data) return { error: "Couldn't save the quote: " + (error?.message ?? "unknown error") };
  return { id: data.id as string, key: data.key as string, total };
}

/**
 * Keep the job in step with its quote. An estimate visit that has already
 * happened becomes an open quote. It stays on the crew's page if someone was sent,
 * so they can still log their hours. Booked work and visits still ahead stay put.
 * A price already on the job is only replaced when `price` says to.
 */
export async function openQuote(sb: Sb, jobId: string, total: number, price: "fill" | "replace" = "fill"): Promise<boolean> {
  const { data: job } = await sb.from("crm_jobs").select("request_id,status,price,scheduled_at,appointment_type,visited_on").eq("id", jobId).maybeSingle();
  if (!job) return false;
  // Their website request has been answered.
  if (job.request_id) await sb.from("estimate_requests").update({ status: "quoted" }).eq("id", job.request_id).in("status", ["new", "contacted", "scheduled"]);
  const patch: Record<string, unknown> = {};
  if (price === "replace" || job.price == null) patch.price = total;
  const visit = job.appointment_type === "estimate" && (job.status === "Scheduled" || job.status === "Quoted");
  if (visit && job.scheduled_at && job.scheduled_at <= nowDallas()) {
    const { data: sent } = await sb.from("crm_job_crew").select("crew_id").eq("job_id", jobId).limit(1);
    Object.assign(patch, { status: "Quoted", visited_on: job.visited_on ?? job.scheduled_at.slice(0, 10), quote_anchor: todayDallas() });
    if (!sent?.length) Object.assign(patch, { scheduled_at: null, appointment_type: null });
  }
  if (Object.keys(patch).length === 0) return true;
  const { error } = await sb.from("crm_jobs").update(patch).eq("id", jobId);
  return !error;
}
