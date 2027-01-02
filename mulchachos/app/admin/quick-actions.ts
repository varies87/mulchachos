"use server";

import { generateText } from "ai";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase-server";
import { priceList } from "@/lib/prices";
import { crewSaid, type CrewReport } from "@/lib/crew";
import { QUICK_MODEL, quickSystem } from "@/lib/quickupdate";
import { answerQuestion, isQuestion, type Answer } from "@/lib/ask";
import { pickCustomers } from "@/lib/pick";
import { tellCrew } from "@/lib/crew-push";
import { busyTime, clashes, type Busy } from "@/lib/busy";
import { getTodos } from "@/lib/todos";
import { lineAmount, openQuote, quoteUrl, storeQuote, type QuoteItem } from "@/lib/quote-store";
import { addDays, dayLabel, exact, owedOn, timeLabel, todayDallas, EXPENSE_CATEGORIES, type Customer, firstName, smsHref, type Job, type Labor } from "@/lib/tracker";

/** A quote he can open and text from Jarvis's answer. */
export interface MadeQuote { id: string; customerId: string; path: string; sms: string | null; first: string }
/** ok false is a question he has to answer. note is a heads-up: nothing failed. choices are answers he can tap. */
export interface QuickResult { ok: boolean; text: string; quote?: MadeQuote; note?: boolean; choices?: string[] }
/** What was just said in the same sitting, so a short reply makes sense. */
export interface Turn { said: string; replied: string }
export interface QuickResponse { results: QuickResult[]; error?: string; reply?: Answer }

type Json = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" && v.trim() !== "" ? v.trim() : null);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : null);
const date = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
const when = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v) ? (v.length === 16 ? v + ":00" : v.slice(0, 19)) : null);
const STATUS = ["Quoted", "Scheduled", "Completed", "Cancelled"];
const METHODS = ["Venmo", "Zelle", "Check", "Cash", "Card", "Other"];
const clean = (h: unknown): Turn[] =>
  (Array.isArray(h) ? h : []).slice(-4).map((t) => ({ said: String(t?.said ?? "").slice(0, 800), replied: String(t?.replied ?? "").slice(0, 800) }));
const append = (old: string | null, add: string | null) => (add ? (old ? `${old}\n${add}` : add) : old);

export async function applyUpdate(input: string, history: Turn[] = []): Promise<QuickResponse> {
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return { results: [], error: "Sign in again." };
  // Only the owner spends money on the AI. The database already keeps everyone else out of the records.
  if (!(await sb.rpc("is_admin")).data) return { results: [], error: "This account can't use Jarvis." };
  const note = input.trim().slice(0, 2000);
  const earlier = clean(history);
  if (note.length < (earlier.length ? 1 : 3)) return { results: [], error: "Say or type an update first." };

  // Questions only read. They never reach the code below that saves things.
  const ask = async (question = note, done: QuickResult[] = []): Promise<QuickResponse> => {
    try {
      const reply = await answerQuestion(sb, question, earlier);
      // Kept with the updates, so what he asks for can shape what Jarvis learns next.
      if (done.length === 0) await sb.from("crm_update_log").insert({ input: note, actions: [], results: [{ ok: true, text: reply.answer }] });
      return { results: done, reply };
    } catch (e) {
      console.error("ask failed:", e);
      if (done.length) return { results: [...done, { ok: false, text: "I saved that, but couldn't answer the question. Ask it again in a minute." }] };
      return { results: [], error: "Claude couldn't answer that right now. Try again in a minute." };
    }
  };
  if (isQuestion(note)) return ask();

  // What the model needs to know, with short references so it can't mistype an id.
  const today = todayDallas();
  const { data: cs } = await sb.from("crm_customers").select("id,name,phone,address").order("name");
  const [{ data: ws }, { data: on }, { data: off }, todos, { data: due }, { data: sent }, prices, { data: rq }] = await Promise.all([
    sb.from("crm_crew").select("id,name").eq("active", true).order("name"),
    sb.from("crm_job_crew").select("job_id,crew_id"),
    sb.from("crm_crew_busy").select("*"),
    getTodos(sb),
    sb.from("crm_labor").select("*").is("paid_at", null),
    sb.from("crm_crew_reports").select("*").is("approved_at", null).order("sent_at"),
    priceList(),
    sb.from("estimate_requests").select("id,name,address,material_name,created_at,status").neq("status", "closed").order("created_at", { ascending: false }).limit(30),
  ]);
  const requests = (rq ?? []) as { id: string; name: string | null; address: string | null; material_name: string | null; created_at: string }[];
  const rRef = new Map(requests.map((r, i) => [`R${i + 1}`, r]));
  const { data: js } = await sb.from("crm_jobs").select("id,customer_id,status,job_date,material,detail,qty,notes,quote_notes,price,paid,scheduled_at,appointment_type,visit_for,created_at").neq("status", "Cancelled").order("created_at", { ascending: false });
  const customers = cs ?? [];
  const jobs = js ?? [];
  const cRef = new Map(customers.map((c, i) => [`C${i + 1}`, c]));
  const cByName = (name: string) => customers.filter((c) => c.name.toLowerCase() === name.toLowerCase());
  const cRefOf = new Map(customers.map((c, i) => [c.id, `C${i + 1}`]));
  const jRef = new Map(jobs.map((j, i) => [`J${i + 1}`, j]));

  const crew = (ws ?? []) as { id: string; name: string }[];
  const owes = (id: string) => owedOn(((due ?? []) as Labor[]).filter((l) => l.crew_id === id));
  const wRef = new Map(crew.map((w, i) => [`W${i + 1}`, w]));
  const openTodos = todos.filter((t) => !t.done_at);
  const tRef = new Map(openTodos.map((t, i) => [`T${i + 1}`, t]));
  const crewOn = (job: string) => (on ?? []).filter((o) => o.job_id === job).map((o) => crew.find((w) => w.id === o.crew_id)?.name).filter(Boolean).join(", ");

  const heard = (job: string) => crewSaid((sent ?? []) as CrewReport[], job, (id) => crew.find((w) => w.id === id)?.name ?? "A Mulchacho");
  // What was measured on a visit is often only in the notes, and a quote needs it.
  const jobNotes = (j: { qty: number | null; notes: string | null; quote_notes: string | null }) => {
    const n = [j.quote_notes, j.notes].filter(Boolean).join(" / ").replace(/\s+/g, " ").slice(0, 600);
    return `${j.qty != null ? ` | qty ${j.qty}` : ""}${n ? ` | notes: ${n}` : ""}`;
  };

  // Every name goes in, so nobody is added twice. Details only for the people in
  // the note, and for jobs that are open or recent.
  const about = new Set(pickCustomers([note, ...earlier.map((t) => t.said)].join(" "), customers as Customer[], jobs as unknown as Job[]).slice(0, 15).map((c) => c.id));
  const since = addDays(today, -30);
  const context = [
    `Today: ${today}, ${new Date(today + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" })}`,
    `Crew: ${crew.map((w, i) => `W${i + 1} ${w.name}${owes(w.id) ? ` (owed ${exact(owes(w.id))})` : ""}`).join(", ") || "none"}`,
    `Open website requests: ${requests.map((r, i) => `R${i + 1} ${r.name ?? "No name"}${r.material_name ? `, ${r.material_name}` : ""}${r.address ? `, ${r.address}` : ""} (${r.created_at.slice(0, 10)})`).join("; ") || "none"}`,
    `Open to-dos: ${openTodos.map((t, i) => `T${i + 1} ${t.what}${t.due_on ? ` (${t.due_on})` : ""}`).join("; ") || "none"}`,
    "Customers (details only for likely matches):",
    ...customers.map((c, i) => `C${i + 1} | ${c.name}${about.has(c.id) ? ` | ${c.phone ?? ""} | ${c.address ?? ""}` : ""}`),
    "Jobs (for likely matches, plus open and recent ones):",
    ...jobs.flatMap((j, i) =>
      about.has(j.customer_id) || j.status !== "Completed" || (j.job_date ?? "") >= since
        ? [`J${i + 1} | ${cRefOf.get(j.customer_id) ?? "?"} | ${j.status}${j.paid ? " paid" : ""} | ${j.job_date ?? "no date"} | ${[j.material, j.detail].filter(Boolean).join(": ").slice(0, about.has(j.customer_id) ? 300 : 60)} | ${j.price != null ? "$" + j.price : "no price"}${j.scheduled_at ? ` | ${j.appointment_type === "estimate" ? "estimate visit" : "job"} at ${j.scheduled_at}${j.visit_for ? `, the visit for J${jobs.findIndex((k) => k.id === j.visit_for) + 1}` : ""}` : ""}${crewOn(j.id) ? ` | crew: ${crewOn(j.id)}` : ""}${about.has(j.customer_id) && (j.status === "Quoted" || j.status === "Scheduled") ? jobNotes(j) : ""}${heard(j.id) ? ` | crew sent (he hasn't checked it yet): ${heard(j.id)}` : ""}`]
        : []),
  ].join("\n");

  let parsed: { actions?: Json[]; questions?: (string | { q?: string; choices?: unknown })[]; ask?: boolean | string } = {};
  try {
    const { text } = await generateText({
      model: QUICK_MODEL,
      system: quickSystem(prices),
      messages: [{ role: "user", content: `${context}${earlier.length ? `\n\nEarlier:\n${earlier.map((t) => `Harrison: ${t.said}\nYou: ${t.replied}`).join("\n")}` : ""}\n\nNote from Harrison:\n${note}` }],
      maxOutputTokens: 3000,
    });
    const json = text.match(/\{[\s\S]*\}/)?.[0];
    parsed = json ? JSON.parse(json) : {};
  } catch (e) {
    console.error("quick update failed:", e);
    return { results: [], error: "Claude couldn't read that right now. Try again in a minute." };
  }

  if (parsed.ask && !parsed.actions?.length) return ask();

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
  // Codes are for the model. If one slips into a sentence, swap in the name.
  const plain = (s: string) => s
    .replace(/\s*\((?:[CJWT]\d+(?:,\s*)?)+\)/g, "")
    .replace(/\bC\d+\b/g, (r) => cRef.get(r)?.name ?? "that customer")
    .replace(/\bJ\d+\b/g, (r) => (jRef.has(r) ? `${name(jRef.get(r)!.customer_id)}'s job` : "that job"))
    .replace(/\bW\d+\b/g, (r) => wRef.get(r)?.name ?? "that Mulchacho")
    .replace(/\bT\d+\b/g, (r) => tRef.get(r)?.what ?? "that to-do")
    .replace(/\bR\d+\b/g, (r) => (rRef.has(r) ? `${rRef.get(r)!.name ?? "that"}'s request` : "that request"));
  /** A heads-up. Nothing failed and nothing needs an answer. */
  const heads = (text: string) => results.push({ ok: true, note: true, text: plain(text) });
  const say = (ok: boolean, text: string, quote?: MadeQuote) => results.push({ ok, text: plain(text), ...(quote ? { quote } : {}) });
  const workers = (v: unknown) => (Array.isArray(v) ? v : [v]).map((r) => wRef.get(String(r ?? "").toUpperCase())).filter((w): w is { id: string; name: string } => !!w);
  const first = (n: string) => n.split(/\s+/)[0];

  /** Put people on a job, tell their phones, and say so if one of them is busy or won't hear about it. */
  const putCrew = async (jobId: string, whose: string, team: { id: string; name: string }[], mode: string, crewNote: string | null, at: string | null) => {
    await tellCrew(sb, jobId, async () => {
      if (crewNote && !crewNote.includes("$")) await sb.from("crm_jobs").update({ crew_note: crewNote }).eq("id", jobId);
      const ids = team.map((w) => w.id);
      if (mode === "remove") { if (ids.length) await sb.from("crm_job_crew").delete().eq("job_id", jobId).in("crew_id", ids); return; }
      if (mode === "replace") {
        const gone = (on ?? []).filter((o) => o.job_id === jobId && !ids.includes(o.crew_id)).map((o) => o.crew_id);
        if (gone.length) await sb.from("crm_job_crew").delete().eq("job_id", jobId).in("crew_id", gone);
      }
      if (ids.length) await sb.from("crm_job_crew").upsert(ids.map((crew_id) => ({ job_id: jobId, crew_id })), { ignoreDuplicates: true });
    });
    const names = team.map((w) => first(w.name)).join(" and ");
    if (mode === "remove") { say(true, `Took ${names} off ${whose}.`); return; }
    say(true, `${names} ${team.length === 1 ? "is" : "are"} on ${whose}${at ? "" : ". It has no time yet, so it isn't on their schedule"}.`);
    if (!at) return;
    const { data: phones } = await sb.from("crm_crew_push").select("crew_id").in("crew_id", team.map((w) => w.id));
    for (const w of team) {
      const hit = clashes(((off ?? []) as Busy[]).filter((b) => b.crew_id === w.id), at)[0];
      if (hit) heads(`${first(w.name)} blocked off ${busyTime(hit)} that day.`);
      if (!phones?.some((p) => p.crew_id === w.id)) heads(`${first(w.name)} doesn't have notifications on, so text him about it.`);
    }
  };

  /** Write the quote page. Nothing is sent: he looks it over and texts it himself. */
  const makeQuote = async (a: Json): Promise<boolean> => {
    const hit = jobOf(a);
    const ref = hit?.visit_for ? jobs.find((k) => k.id === hit.visit_for) ?? null : hit; // the quote belongs to the job, not its visit
    const c = customerOf(a.customer) ?? (ref ? { id: ref.customer_id, name: name(ref.customer_id) } : null);
    if (!c) { say(false, "Who is the quote for?"); return false; }
    if (ref && ref.customer_id !== c.id) { say(false, `That job isn't ${c.name}'s. Which job is the quote for?`); return false; }
    const items: QuoteItem[] = (Array.isArray(a.items) ? (a.items as Json[]) : []).flatMap((i) => {
      const description = str(i?.description);
      const it = { description: description ?? "", qty: num(i?.qty), unit: str(i?.unit), unitPrice: num(i?.unit_price), amount: num(i?.amount) ?? NaN };
      const amount = lineAmount(it);
      return description && amount > 0 ? [{ ...it, amount }] : [];
    });
    // One bad line would make the total wrong, so it is all or nothing.
    if (!items.length || items.length !== (a.items as Json[]).length) { say(false, `I need an amount and a price for ${c.name}'s quote. Say it like "55 bags at $8".`); return false; }
    // A finished job keeps its own price. New work gets a new job.
    const open = ref && (ref.status === "Quoted" || ref.status === "Scheduled") ? ref : null;
    let jobId = open?.id;
    const only = items.length === 1 ? items[0] : null;
    const facts = { material: str(a.material), detail: str(a.detail) ?? only?.description ?? null, qty: only?.qty ?? null };
    if (!jobId) {
      const { data: row } = await sb.from("crm_jobs").insert({ customer_id: c.id, status: "Quoted", ...facts }).select("id").single();
      if (!row) { say(false, `${c.name}'s quote didn't save.`); return false; }
      jobId = row.id as string;
    }
    const q = await storeQuote(sb, { customerId: c.id, jobId, title: str(a.title) ?? "", intro: str(a.intro) ?? "", notes: str(a.notes) ?? "", items });
    if ("error" in q) { say(false, q.error); return false; }
    // A booked job keeps its agreed price unless it had none.
    const booked = open?.status === "Scheduled" && open.appointment_type !== "estimate";
    const kept = await openQuote(sb, jobId, q.total, booked ? "fill" : "replace");
    if (open && facts.qty != null && !booked) await sb.from("crm_jobs").update({ qty: facts.qty }).eq("id", jobId);
    const { data: cu } = await sb.from("crm_customers").select("name,phone,no_texts").eq("id", c.id).maybeSingle();
    const hi = firstName(cu?.name ?? c.name);
    const sms = cu?.phone && !cu.no_texts ? smsHref(cu.phone, `Hi ${hi}, this is Harrison with the Mulchachos. Here is your quote: ${quoteUrl(q.key)}`) : null;
    const math = items.map((i) => (i.qty != null && i.unitPrice != null ? `${i.qty} ${i.unit ?? ""} at ${exact(i.unitPrice)}`.replace(/\s+/g, " ") : exact(i.amount))).join(" + ");
    say(true, `${c.name}'s quote is ready: ${math}, ${exact(q.total)} total. Look it over, then send it.`, { id: q.id, customerId: c.id, path: `/quote/${q.key}`, sms, first: hi });
    if (!kept) say(false, "The quote saved, but the job's price didn't update.");
    return true;
  };
  let quoteFailed = false;

  // Customers and job details first, so a quote in the same note can use them. To-dos last.
  const order = (a: Json) => (a.type === "finish_todo" ? 2 : a.type === "make_quote" ? 1 : 0);
  for (const a of (parsed.actions ?? []).slice(0, 12).sort((x, y) => order(x) - order(y))) {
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
        if (Object.keys(patch).length === 0) { heads(`${c.name} already had that.`); continue; }
        await sb.from("crm_customers").update(patch).eq("id", c.id);
        say(true, `Updated ${c.name}: ${Object.keys(patch).join(", ")}.`);
      } else if (type === "add_job") {
        const c = customerOf(a.customer);
        if (!c) { say(false, "Couldn't tell which customer the new job is for."); continue; }
        const status = STATUS.includes(String(a.status)) ? String(a.status) : "Quoted";
        const sched = when(a.scheduled_at);
        const appt = a.appointment_type === "estimate" ? "estimate" : a.appointment_type === "job" ? "job" : sched ? "job" : null;
        const method = METHODS.includes(String(a.payment_method)) ? String(a.payment_method) : null;
        const { data: row } = await sb.from("crm_jobs").insert({
          customer_id: c.id, status, job_date: date(a.job_date) ?? (status === "Completed" ? today : sched ? sched.slice(0, 10) : null),
          material: str(a.material), detail: str(a.detail), price: num(a.price), paid: a.paid === true, payment_method: method,
          scheduled_at: sched, appointment_type: sched ? appt : null, notes: str(a.notes),
        }).select("id").single();
        if (!row) { say(false, `That job for ${c.name} didn't save.`); continue; }
        say(true, `Added a ${status.toLowerCase()} ${appt === "estimate" ? "estimate" : "job"} for ${c.name}${num(a.price) != null ? ` at $${num(a.price)}` : ""}.`);
        const team = workers(a.crew);
        if (team.length) await putCrew(row.id, `${c.name}'s ${appt === "estimate" ? "estimate" : "job"}`, team, "add", str(a.crew_note), sched);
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
        if (sched) {
          patch.scheduled_at = sched;
          patch.appointment_type = a.appointment_type === "estimate" || j.visit_for ? "estimate" : "job";
        }
        if (num(a.material_cost) != null) patch.material_cost = num(a.material_cost);
        if (num(a.other_cost) != null) patch.other_cost = num(a.other_cost);
        if (Object.keys(patch).length === 0) { heads(`${name(j.customer_id)}'s job already had that.`); continue; }
        await tellCrew(sb, j.id, () => sb.from("crm_jobs").update(patch).eq("id", j.id));
        say(true, `${name(j.customer_id)}: ${Object.keys(patch).map((k) => k.replace("_", " ")).join(", ")} updated.`);
      } else if (type === "set_crew") {
        const j = jobOf(a);
        const team = workers(a.crew);
        if (!j || team.length === 0) { say(false, "Couldn't tell who goes on which job."); continue; }
        // The time may have been set a moment ago, in this same note.
        const { data: cur } = await sb.from("crm_jobs").select("scheduled_at,appointment_type").eq("id", j.id).maybeSingle();
        await putCrew(j.id, `${name(j.customer_id)}'s ${cur?.appointment_type === "estimate" ? "estimate" : "job"}`, team, String(a.mode ?? "add"), str(a.crew_note), cur?.scheduled_at ?? null);
      } else if (type === "make_quote") {
        if (!(await makeQuote(a))) quoteFailed = true;
      } else if (type === "texted") {
        const j = jobOf(a);
        if (!j || j.status !== "Quoted") { say(false, "Couldn't tell which quote that text was about."); continue; }
        const { data: q } = await sb.from("crm_jobs").select("remind_on").eq("id", j.id).maybeSingle();
        await sb.from("crm_jobs").update({ quote_followup_at: today, text_draft: null, ...(q?.remind_on && q.remind_on <= today ? { remind_on: null, quote_anchor: today } : {}) }).eq("id", j.id);
        say(true, `Noted that you texted ${name(j.customer_id)}.`);
      } else if (type === "add_todo") {
        const what = str(a.what);
        if (!what) { say(false, "What should I put on your list?"); continue; }
        const due = date(a.due);
        const time = due && typeof a.time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(a.time) ? a.time : null;
        const { error } = await sb.from("crm_todos").insert({ what: plain(what).slice(0, 300), due_on: due, due_time: time, customer_id: customerOf(a.customer)?.id ?? null, by_jarvis: true });
        say(!error, error ? "That to-do didn't save." : `On your list: ${what}${due ? `. I'll remind you ${dayLabel(due, today).replace(/^To/, "to")}${time ? ` at ${timeLabel(`${due}T${time}`)}` : ""}` : ""}.`);
      } else if (type === "paid_crew") {
        const team = workers(a.crew);
        if (team.length === 0) { say(false, "Couldn't tell who you paid."); continue; }
        for (const w of team) {
          const owed = owes(w.id);
          const said = num(a.amount);
          if (owed === 0) { say(false, `I don't have anything owed to ${first(w.name)}. His hours may still need your approval.`); continue; }
          if (said != null && team.length === 1 && Math.abs(said - owed) > 0.005) { say(false, `You owe ${first(w.name)} ${exact(owed)}, not ${exact(said)}. I left it as owed. If you're all square, say "mark ${first(w.name)} paid".`); continue; }
          const { error } = await sb.from("crm_labor").update({ paid_at: new Date().toISOString() }).in("id", ((due ?? []) as Labor[]).filter((l) => l.crew_id === w.id).map((l) => l.id)).is("paid_at", null);
          say(!error, error ? "That didn't save." : `Marked ${first(w.name)} paid, ${exact(owed)}.`);
        }
      } else if (type === "finish_todo") {
        const t = tRef.get(String(a.todo ?? "").toUpperCase());
        if (!t) { say(false, "Couldn't find that on your list."); continue; }
        if (quoteFailed && /quote|estimate/i.test(t.what)) continue; // it isn't done yet
        await sb.from("crm_todos").update({ done_at: new Date().toISOString() }).eq("id", t.id);
        say(true, `Crossed off: ${t.what}.`);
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
      } else if (type === "close_request") {
        const r = rRef.get(String(a.request ?? "").toUpperCase());
        if (!r) { say(false, "Which request should I close?"); continue; }
        const { error } = await sb.from("estimate_requests").update({ status: "closed" }).eq("id", r.id);
        if (error) { console.error("close request failed:", error.message); say(false, `${r.name ?? "That"}'s request didn't close.`); continue; }
        say(true, `Closed ${r.name ?? "that"}'s request. It's off your list but still on file.`);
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
  for (const q of (parsed.questions ?? []).slice(0, 4)) {
    const text = typeof q === "string" ? str(q) : str(q?.q);
    if (!text) continue;
    const choices = typeof q === "object" && Array.isArray(q?.choices) ? q.choices.map((c) => plain(String(c ?? "").trim()).slice(0, 60)).filter(Boolean).slice(0, 4) : [];
    results.push({ ok: false, text: plain(text), ...(choices.length > 1 ? { choices } : {}) });
  }
  const next = typeof parsed.ask === "string" ? parsed.ask.trim() : "";
  if (results.length === 0 && !next) say(false, "I didn't find anything to record in that.");

  await sb.from("crm_update_log").insert({ input: note, actions: parsed.actions ?? [], results });
  for (const p of ["today", "followups", "clients", "schedule", "quotes", "money", "crew", "requests"]) revalidatePath(`/admin/${p}`);
  return next ? ask(next, results) : { results };
}
