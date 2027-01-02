"use server";

import { generateText } from "ai";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase-server";
import { ADVISOR_MODEL } from "@/lib/advisor";
import { EXPENSE_CATEGORIES } from "@/lib/tracker";

const PROMPT = `Read this receipt for a mulch and rock delivery business in Dallas. Reply with JSON only, no other words:
{"vendor": string or null, "date": "YYYY-MM-DD" or null, "total": number (the final total paid, with tax), "category": one of ${JSON.stringify(EXPENSE_CATEGORIES)}, "summary": short description of what was bought}
If the image is not a receipt, reply {"error": "not a receipt"}.`;

export interface ReceiptResult { ok?: boolean; error?: string }

/** The photo is already in the receipts bucket. Read it with Claude and log an expense. */
export async function extractReceipt(path: string): Promise<ReceiptResult> {
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return { error: "Sign in again." };
  if (!(await sb.rpc("is_admin")).data) return { error: "This account can't do that." };

  const { data: signed } = await sb.storage.from("receipts").createSignedUrl(path, 300);
  if (!signed?.signedUrl) return { error: "Couldn't open the photo." };

  let parsed: { vendor?: string | null; date?: string | null; total?: number; category?: string; summary?: string; error?: string } = {};
  try {
    const { text } = await generateText({
      model: ADVISOR_MODEL,
      messages: [{ role: "user", content: [{ type: "text", text: PROMPT }, { type: "image", image: new URL(signed.signedUrl) }] }],
      maxOutputTokens: 1500,
    });
    const json = text.match(/\{[\s\S]*\}/)?.[0];
    parsed = json ? JSON.parse(json) : {};
  } catch (e) {
    console.error("receipt read failed:", e);
  }

  // Keep the photo either way, so nothing is lost. Blank fields can be filled in by hand.
  const ok = !parsed.error && typeof parsed.total === "number";
  const date = parsed.date && /^\d{4}-\d{2}-\d{2}$/.test(parsed.date) ? parsed.date : null;
  const { error } = await sb.from("crm_expenses").insert({
    vendor: parsed.vendor ?? null,
    expense_date: date,
    amount: ok ? parsed.total : 0,
    category: EXPENSE_CATEGORIES.includes(parsed.category ?? "") ? parsed.category : null,
    notes: parsed.summary ?? (ok ? null : "Couldn't read this one. Fill in the details."),
    receipt_path: path,
  });
  if (error) return { error: "Couldn't save the expense." };
  revalidatePath("/admin/money");
  return ok ? { ok: true } : { error: "Saved the photo, but couldn't read it. Fill in the details below." };
}
