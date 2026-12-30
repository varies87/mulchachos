import type { supabaseServer } from "@/lib/supabase-server";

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
  const { data: last } = await sb.from("crm_quotes").select("id,via").eq("job_id", q.jobId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  const { data, error } = last?.via === "saved"
    ? await sb.from("crm_quotes").update({ ...row, created_at: new Date().toISOString() }).eq("id", last.id).select("id,key").single()
    : await sb.from("crm_quotes").insert(row).select("id,key").single();
  if (error || !data) return { error: "Couldn't save the quote: " + (error?.message ?? "unknown error") };
  return { id: data.id as string, key: data.key as string, total };
}
