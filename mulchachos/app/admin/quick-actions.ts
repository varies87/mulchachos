"use server";

import { generateText } from "ai";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase-server";
import { QUICK_MODEL, QUICK_SYSTEM } from "@/lib/quickupdate";
import { answerQuestion, isQuestion, type Answer } from "@/lib/ask";
import { pickCustomers } from "@/lib/pick";
import { tellCrew } from "@/lib/crew-push";
import { addDays, todayDallas, EXPENSE_CATEGORIES, type Customer, type Job } from "@/lib/tracker";

export interface QuickResult { ok: boolean; text: string }
export interface QuickResponse { results: QuickResult[]; error?: string; reply?: Answer }

type Json = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" && v.trim() !== "" ? v.trim() : null);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : null);
const date = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
const when = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v) ? (v.length === 16 ? v + ":00" : v.slice(0, 19)) : null);
const STATUS = ["Quoted", "Scheduled", "Completed", "Cancelled"];
const METHODS = ["Venmo", "Zelle", "Check", "Cash", "Card", "Other"];
const append = (old: string | null, add: string | null) => (add ? (old ? `${old}\n${add}` : add) : old);

export async function applyUpdate(input: string): Promise<QuickResponse> {
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return { results: [], error: "Sign in again." };
  const note = input.trim().slice(0, 2000);
  if (note.length < 3) return { results: [], error: "Say or type an update first." };

  // Questions only read. They never reach the code below that saves things.
  const ask = async (): Promise<QuickResponse> => {
    try {
      return { results: [], reply: await answerQuestion(sb, note) };
    } catch (e) {
      console.error("ask failed:", e);
      return { results: [], error: "Claude couldn't answer that right now. Try again in a minute." };
    }
  };
  if (isQuestion(note)) return ask();

  // What the model needs to know, with short references so it can't mistype an id.
  const today = todayDallas();
  const { data: cs } = await sb.from("crm_customers").select("id,name,phone,address").order("name");
  const { data: js } = await sb.from("crm_jobs").select("id,customer_id,status,job_date,material,detail,price,paid,scheduled_at,appointment_type,created_at").neq("status", "Cancelled").order("created_at", { ascending: false });
  const customers = cs ?? [];
  const jobs = js ?? [];
  const cRef = new Map(customers.map((c, i) => [`C${i + 1}`, c]));
  const cByName = (name: string) => customers.filter((c) => c.name.toLowerCase() === name.toLowerCase());
  const cRefOf = new Map(customers.map((c, i) => [c.id, `C${i + 1}`]));
  const jRef = new Map(jobs.map((j, i) => [`J${i + 1}`, j]));

  // Every name goes in, so nobody is added twice. Details only for the people in
  // the note, and for jobs that are open or recent.
  const about = new Set(pickCustomers(note, customers as Customer[], jobs as unknown as Job[]).slice(0, 15).map((c) => c.id));
  const since = addDays(today, -30);
  const context = [
    `Today: ${today}`,
    "Customers (details only for likely matches):",
    ...customers.map((c, i) => `C${i + 1} | ${c.name}${about.has(c.id) ? ` | ${c.phone ?? ""} | ${c.address ?? ""}` : ""}`),
    "Jobs (for likely matches, plus open and recent ones):",
    ...jobs.flatMap((j, i) =>
      about.has(j.customer_id) || j.status !== "Completed" || (j.job_date ?? "") >= since
        ? [`J${i + 1} | ${cRefOf.get(j.customer_id) ?? "?"} | ${j.status}${j.paid ? " paid" : ""} | ${j.job_date ?? "no date"} | ${[j.material, j.detail].filter(Boolean).join(": ").slice(0, 60)} | ${j.price != null ? "$" + j.price : "no price"}${j.scheduled_at ? " | at " + j.scheduled_at : ""}`]
        : []),
  ].join("\n");

  let parsed: { actions?: Json[]; questions?: string[]; ask?: boolean } = {};
  try {
    const { text } = await generateText({
      model: QUICK_MODEL,
      system: QUICK_SYSTEM,
      messages: [{ role: "user", content: `${context}\n\nNote from Harrison:\n${note}` }],
      maxOutputTokens: 3000,
    });
    const json = text.match(/\{[\s\S]*\}/)?.[0];
    parsed = json ? JSON.parse(json) : {};
  } catch (e) {
    console.error("quick update failed:", e);
    return { results: [], error: "Claude couldn't read that right now. Try again in a minute." };
  }

  if (parsed.ask === true && !parsed.actions?.length) return ask();

  const results: QuickResult[] = [];
  const made = new Map<string, string>(); // customers created in this batch, by lowercase name
  const name = (id: string) => customers.find((c) => c.id === id)?.name ?? [...made.entries()].find(([, v]) => v === id)?.[0] ?? "customer";

  const customerOf = (ref: unknown): { id: string; name: string } | null => {
    const r = str(ref);
    if (!r) return null;
    const hit = cRef.get(r.toUpperCase());
    if (hit) return { id: hit.id, name: hit.name };
    const batch = made.get(r.toLowerCase());
    if (batch) return { id: batch, name: r };
    const byName = cByName(r);
    return byName.length === 1 ? { id: byName[0].id, name: byName[0].name } : null;
  };
  const jobOf = (a: Json) => {
    const r = str(a.job);
    if (r && jRef.has(r.toUpperCase())) return jRef.get(r.toUpperCase())!;
    return null;
  };
  const say = (ok: boolean, text: string) => results.push({ ok, text });

  for (const a of (parsed.actions ?? []).slice(0, 12)) {
    try {
      const type = str(a.type);
      if (type === "add_customer") {
        const n = str(a.name);
        if (!n) { say(false, "A new customer had no name."); continue; }
        const { data } = await sb.from("crm_customers").insert({ name: n, phone: str(a.phone), email: str(a.email), address: str(a.address), lead_source: str(a.lead_source), notes: str(a.notes) }).select("id").single();
        if (data) { made.set(n.toLowerCase(), data.id); say(true, `Added ${n} as a customer.`); }
      } else if (type === "update_customer") {
        const c = customerOf(a.customer);
        if (!c) { say(false, "Couldn't tell which customer to update."); continue; }
        const { data: cur } = await sb.from("crm_customers").select("notes,preferences,future_projects").eq("id", c.id).single();
        const patch: Json = {};
        for (const k of ["phone", "email", "address"]) if (str(a[k])) patch[k] = str(a[k]);
        if (str(a.notes_append)) patch.notes = append(cur?.notes ?? null, str(a.notes_append));
        if (str(a.preferences_append)) patch.preferences = append(cur?.preferences ?? null, str(a.preferences_append));
        if (str(a.future_projects_append)) patch.future_projects = append(cur?.future_projects ?? null, str(a.future_projects_append));
        if (a.left_review === true) patch.left_review = true;
        if (a.no_texts === true) patch.no_texts = true;
        if (Object.keys(patch).length === 0) { say(false, `Nothing to change for ${c.name}.`); continue; }
        await sb.from("crm_customers").update(patch).eq("id", c.id);
        say(true, `Updated ${c.name}: ${Object.keys(patch).join(", ")}.`);
      } else if (type === "add_job") {
        const c = customerOf(a.customer);
        if (!c) { say(false, "Couldn't tell which customer the new job is for."); continue; }
        const status = STATUS.includes(String(a.status)) ? String(a.status) : "Quoted";
        const sched = when(a.scheduled_at);
        const appt = a.appointment_type === "estimate" ? "estimate" : a.appointment_type === "job" ? "job" : sched ? "job" : null;
        const method = METHODS.includes(String(a.payment_method)) ? String(a.payment_method) : null;
        await sb.from("crm_jobs").insert({
          customer_id: c.id, status, job_date: date(a.job_date) ?? (status === "Completed" ? today : sched ? sched.slice(0, 10) : null),
          material: str(a.material), detail: str(a.detail), price: num(a.price), paid: a.paid === true, payment_method: method,
          scheduled_at: sched, appointment_type: sched ? appt : null, notes: str(a.notes),
        });
        say(true, `Added a ${status.toLowerCase()} ${appt === "estimate" ? "estimate" : "job"} for ${c.name}${num(a.price) != null ? ` at $${num(a.price)}` : ""}.`);
      } else if (type === "update_job") {
        const j = jobOf(a);
        if (!j) { say(false, "Couldn't tell which job to update."); continue; }
        const { data: cur } = await sb.from("crm_jobs").select("notes").eq("id", j.id).single();
        const patch: Json = {};
        if (STATUS.includes(String(a.status))) patch.status = a.status;
        if (num(a.price) != null) patch.price = num(a.price);
        if (a.paid === true) patch.paid = true;
        if (METHODS.includes(String(a.payment_method))) patch.payment_method = a.payment_method;
        if (date(a.job_date)) patch.job_date = date(a.job_date);
        if (patch.status === "Completed" && !patch.job_date && !j.job_date) patch.job_date = today;
        for (const k of ["material", "detail"]) if (str(a[k])) patch[k] = str(a[k]);
        if (str(a.notes_append)) patch.notes = append(cur?.notes ?? null, str(a.notes_append));
        const sched = when(a.scheduled_at);
        if (sched) { patch.scheduled_at = sched; patch.appointment_type = a.appointment_type === "estimate" ? "estimate" : "job"; }
        if (num(a.material_cost) != null) patch.material_cost = num(a.material_cost);
        if (num(a.other_cost) != null) patch.other_cost = num(a.other_cost);
        if (Object.keys(patch).length === 0) { say(false, "Nothing to change on that job."); continue; }
        await tellCrew(sb, j.id, () => sb.from("crm_jobs").update(patch).eq("id", j.id));
        say(true, `${name(j.customer_id)}: ${Object.keys(patch).map((k) => k.replace("_", " ")).join(", ")} updated.`);
      } else if (type === "add_labor") {
        const j = jobOf(a);
        const hours = num(a.hours);
        if (!j || hours == null) { say(false, "Couldn't place those crew hours on a job."); continue; }
        await sb.from("crm_labor").insert({ job_id: j.id, worker: str(a.worker) ?? "", hours, rate: num(a.rate) ?? 20 });
        say(true, `Added ${hours} hrs${str(a.worker) ? ` for ${str(a.worker)}` : ""} on ${name(j.customer_id)}'s job.`);
      } else if (type === "add_expense") {
        const amount = num(a.amount);
        if (amount == null) { say(false, "An expense had no amount."); continue; }
        const j = jobOf(a);
        const cat = EXPENSE_CATEGORIES.includes(String(a.category)) ? String(a.category) : null;
        await sb.from("crm_expenses").insert({ vendor: str(a.vendor), amount, category: cat, expense_date: date(a.date) ?? today, notes: str(a.notes), job_id: j?.id ?? null });
        say(true, `Logged $${amount} at ${str(a.vendor) ?? "an expense"}${j ? ` for ${name(j.customer_id)}'s job` : ""}.`);
      } else if (type === "snooze_quote") {
        const j = jobOf(a);
        const on = date(a.remind_on);
        if (!j || !on) { say(false, "Couldn't set that reminder."); continue; }
        await sb.from("crm_jobs").update({ remind_on: on }).eq("id", j.id);
        say(true, `${name(j.customer_id)}'s quote will remind you ${on}.`);
      } else if (type === "checkin") {
        const c = customerOf(a.customer);
        const kind = String(a.kind);
        const result = a.result === "skip" ? "skip" : "done";
        if (!c) { say(false, "Couldn't tell whose check-in that was."); continue; }
        if (kind === "annual") await sb.from("crm_customers").update({ last_annual_checkin: today }).eq("id", c.id);
        else {
          const j = jobOf(a);
          if (!j || (kind !== "48h" && kind !== "6mo")) { say(false, `Couldn't tell which job ${c.name}'s check-in was for.`); continue; }
          await sb.from("crm_jobs").update({ [kind === "48h" ? "checkin_48h" : "checkin_6mo"]: result }).eq("id", j.id);
        }
        say(true, `Marked ${c.name}'s ${kind} check-in ${result}.`);
      } else {
        say(false, "Skipped something I didn't understand.");
      }
    } catch (e) {
      console.error("quick action failed:", e);
      say(false, "One change didn't save.");
    }
  }
  // A job was just finished with no costs mentioned: ask once, so profit is real.
  const acts = (parsed.actions ?? []).slice(0, 12);
  for (const a of acts) {
    const j = str(a.type) === "update_job" && a.status === "Completed" ? jobOf(a) : null;
    if (!j || num(a.material_cost) != null || acts.some((b) => ["add_labor", "add_expense"].includes(str(b.type) ?? "") && jobOf(b)?.id === j.id)) continue;
    const who = name(j.customer_id);
    say(false, `What did ${who}'s job cost you? Say it like "${who}: materials $180, Luke 3 hours".`);
  }
  for (const q of (parsed.questions ?? []).slice(0, 4)) if (str(q)) say(false, String(q));
  if (results.length === 0) say(false, "I didn't find anything to record in that.");

  await sb.from("crm_update_log").insert({ input: note, actions: parsed.actions ?? [], results });
  for (const p of ["today", "followups", "clients", "schedule", "quotes", "money"]) revalidatePath(`/admin/${p}`);
  return { results };
}
