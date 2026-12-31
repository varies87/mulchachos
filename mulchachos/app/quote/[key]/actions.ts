"use server";

import { after } from "next/server";
import { flushNotices } from "@/lib/crew-notices";
import { supabasePublic } from "@/lib/supabase-public";

export type QuoteState = "open" | "accepted" | "changed" | "closed";

/** The customer tapped yes. Null means it didn't go through. */
export async function acceptQuotePage(key: string): Promise<QuoteState | null> {
  if (!/^[0-9a-f]{24}$/.test(key)) return null;
  const { data, error } = await supabasePublic().rpc("quote_accept", { k: key });
  if (error) { console.error("quote accept failed:", error.message); return null; }
  after(flushNotices);
  return (data as QuoteState | null) ?? null;
}
