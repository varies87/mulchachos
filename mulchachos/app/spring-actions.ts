"use server";

import { cookies } from "next/headers";
import { looksLikeEmail } from "@/lib/notify";
import { supabasePublic } from "@/lib/supabase-public";

/** Adds an email to the spring reminder list. Signing up twice is fine. */
export async function joinSpringList(_: unknown, formData: FormData): Promise<{ ok?: boolean; error?: string }> {
  if (String(formData.get("website") ?? "")) return { ok: true }; // hidden field: only bots fill it in
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!looksLikeEmail(email) || email.length > 254) return { error: "That email does not look right." };

  let source: string | null = null;
  try {
    source = decodeURIComponent((await cookies()).get("phm_utm")?.value ?? "").slice(0, 80) || null;
  } catch { /* leave it blank */ }

  const { error } = await supabasePublic().from("spring_reminders").insert({ email, source });
  if (error && error.code !== "23505") {
    console.error("spring list signup failed:", error.code, error.message);
    return { error: "That didn't go through. Please try again." };
  }
  return { ok: true };
}
