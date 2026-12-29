import type { supabaseServer } from "@/lib/supabase-server";
import type { QuoteItem } from "@/lib/quote-pdf";

type Sb = Awaited<ReturnType<typeof supabaseServer>>;

export const QUOTE_LINK_SECONDS = 60 * 60 * 24 * 60; // texted links last 60 days

/** Keep the PDF in storage and add a row to the quote log. */
export async function archiveQuote(
  sb: Sb,
  q: {
    customerId: string;
    jobId: string | null;
    items: QuoteItem[];
    total: number;
    intro?: string;
    notes?: string;
    via: "email" | "saved" | "text";
    sentTo?: string | null;
    bytes: Uint8Array;
  },
): Promise<{ id: string | null; path: string | null; error?: string }> {
  const path = `${q.customerId}/${Date.now()}.pdf`;
  const up = await sb.storage.from("quotes").upload(path, q.bytes, { contentType: "application/pdf" });
  const stored = up.error ? null : path;
  const { data, error } = await sb
    .from("crm_quotes")
    .insert({
      customer_id: q.customerId,
      job_id: q.jobId,
      total: q.total,
      items: q.items,
      intro: q.intro || null,
      notes: q.notes || null,
      via: q.via,
      sent_to: q.sentTo ?? null,
      pdf_path: stored,
    })
    .select("id")
    .single();
  if (error) return { id: null, path: stored, error: error.message };
  return { id: data?.id ?? null, path: stored, error: up.error?.message };
}

export async function signedQuoteUrl(sb: Sb, path: string | null, seconds = QUOTE_LINK_SECONDS): Promise<string | null> {
  if (!path) return null;
  const { data } = await sb.storage.from("quotes").createSignedUrl(path, seconds);
  return data?.signedUrl ?? null;
}

/** Links for many PDFs in one request, keyed by storage path. */
export async function signedQuoteUrls(sb: Sb, paths: (string | null)[], seconds = QUOTE_LINK_SECONDS): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const list = paths.filter((p): p is string => !!p);
  if (list.length === 0) return out;
  const { data } = await sb.storage.from("quotes").createSignedUrls(list, seconds);
  for (const u of data ?? []) if (u.path && u.signedUrl) out.set(u.path, u.signedUrl);
  return out;
}
