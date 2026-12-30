"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { flushNotices } from "@/lib/crew-notices";
import { supabasePublic } from "@/lib/supabase-public";

const isKey = (k: string) => /^[0-9a-f]{32}$/.test(k);

export async function crewOpened(key: string, fromHome: boolean) {
  if (isKey(key)) await supabasePublic().rpc("crew_opened", { k: key, from_home: fromHome });
}

/** Send hours and what was used to Harrison. Returns a message only when it didn't work. */
export async function sendReport(key: string, jobId: string, r: { hours: string; amount: string; unit: string; note: string }, visit = false): Promise<string> {
  const hours = visit ? 1 : Number(r.hours); // the database pays a visit one hour whatever is sent
  const amount = r.amount.trim() === "" ? null : Number(r.amount);
  if (!(hours > 0 && hours <= 24)) return "Put in your hours, like 3 or 4.5.";
  if (amount != null && !(amount >= 0 && amount <= 5000)) return "Check the amount you used.";
  if (!isKey(key)) return "This link is off. Ask Harrison for a new one.";
  const { data, error } = await supabasePublic().rpc("crew_report", {
    k: key, p_job: jobId, p_hours: hours, p_amount: amount, p_unit: r.unit === "yards" ? "yards" : "bags", p_note: r.note,
  });
  if (error) return "That didn't send. Check your signal and try again.";
  if (!data) return "This job is already closed. Text Harrison if something needs to change.";
  after(flushNotices);
  revalidatePath(`/crew/${key}`);
  return "";
}

export interface BlockInput { weekly: boolean; days: number[]; from: string; to: string; allDay: boolean; start: string; end: string; note: string }

/** Block off time he can't work. Returns a message only when it didn't save. */
export async function addBusy(key: string, b: BlockInput): Promise<string> {
  const isDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d);
  const isTime = (t: string) => /^\d{2}:\d{2}$/.test(t);
  const days = [...new Set(b.days)].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
  if (!isDate(b.from)) return "Pick a day.";
  if (b.weekly && days.length === 0) return "Pick at least one day of the week.";
  if (!b.weekly && (!isDate(b.to) || b.to < b.from)) return "The last day has to be on or after the first day.";
  if (!b.allDay && !(isTime(b.start) && isTime(b.end) && b.end > b.start)) return "The end time has to be after the start time.";
  if (!isKey(key)) return "This link is off. Ask Harrison for a new one.";
  const { data, error } = await supabasePublic().rpc("crew_busy_add", {
    k: key, p_start: b.from, p_end: b.weekly ? null : b.to, p_days: b.weekly ? days : null,
    p_from: b.allDay ? null : b.start, p_to: b.allDay ? null : b.end, p_note: b.note,
  });
  if (error || !data) return "That didn't save. Check the dates and your signal, then try again.";
  revalidatePath(`/crew/${key}`);
  return "";
}

export async function removeBusy(key: string, id: string): Promise<boolean> {
  if (!isKey(key)) return false;
  const { data } = await supabasePublic().rpc("crew_busy_remove", { k: key, p_id: id });
  revalidatePath(`/crew/${key}`);
  return !!data;
}

/** "I'm in" or "Can't make it". Harrison gets a notification. */
export async function answerJob(key: string, jobId: string, yes: boolean): Promise<boolean> {
  if (!isKey(key)) return false;
  const { data, error } = await supabasePublic().rpc("crew_answer", { k: key, p_job: jobId, p_in: yes });
  if (error || !data) return false;
  after(flushNotices);
  revalidatePath(`/crew/${key}`);
  return true;
}

/** Clock in or out. The time comes from the server, not his phone. */
export async function clock(key: string, jobId: string, start: boolean): Promise<string> {
  if (!isKey(key)) return "This link is off. Ask Harrison for a new one.";
  const { data, error } = await supabasePublic().rpc("crew_clock", { k: key, p_job: jobId, p_in: start });
  if (error || typeof data !== "string") return "That didn't go through. Check your signal and try again.";
  revalidatePath(`/crew/${key}`);
  if (data === "") return "";
  if (data === "day") return "You can only clock in on the day of the job.";
  if (data.startsWith("busy:")) return `You're still clocked in at ${data.slice(5)}. Clock out there first.`;
  if (data === "closed") return "This job is already done. Text Harrison if your hours are off.";
  return "This job isn't on your list anymore. Text Harrison.";
}
