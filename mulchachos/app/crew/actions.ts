"use server";

import { revalidatePath } from "next/cache";
import { supabasePublic } from "@/lib/supabase-public";

const isKey = (k: string) => /^[0-9a-f]{32}$/.test(k);

export async function crewOpened(key: string, fromHome: boolean) {
  if (isKey(key)) await supabasePublic().rpc("crew_opened", { k: key, from_home: fromHome });
}

/** Send hours and what was used to Harrison. Returns a message only when it didn't work. */
export async function sendReport(key: string, jobId: string, r: { hours: string; amount: string; unit: string; note: string }): Promise<string> {
  const hours = Number(r.hours);
  const amount = r.amount.trim() === "" ? null : Number(r.amount);
  if (!(hours > 0 && hours <= 24)) return "Put in your hours, like 3 or 4.5.";
  if (amount != null && !(amount >= 0 && amount <= 5000)) return "Check the amount you used.";
  if (!isKey(key)) return "This link is off. Ask Harrison for a new one.";
  const { data, error } = await supabasePublic().rpc("crew_report", {
    k: key, p_job: jobId, p_hours: hours, p_amount: amount, p_unit: r.unit === "yards" ? "yards" : "bags", p_note: r.note,
  });
  if (error) return "That didn't send. Check your signal and try again.";
  if (!data) return "Harrison already closed this job. Text him the change.";
  revalidatePath(`/crew/${key}`);
  return "";
}
