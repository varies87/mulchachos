// Customer tracker: types, follow-up schedule, and the text drafts.

export interface Customer {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  zip: string | null;
  lead_source: string | null;
  notes: string | null;
  preferences: string | null;
  future_projects: string | null;
  left_review: boolean;
  last_annual_checkin: string | null;
  lat?: number | null; // pin on the map, from geo_address
  lng?: number | null;
  geo_address?: string | null;
  text_ok_at?: string | null; // ticked "text me reminders" on the website
  no_texts?: boolean; // asked us to stop
  rock_asked_on?: string | null; // last time we offered them rock
  texts?: string[]; // days we sent them a sales text, last 12 months
}

// The texting rule: at most four sales texts a year (after the job, six months,
// spring and fall), never two within a month, and none once someone says stop.
export const MAX_TEXTS = 4;
export const TEXT_GAP = 30;
export const DAILY_TEXTS = 10;

/** The first day another sales text is fine, or null when they shouldn't get one. */
export function nextTextDay(c: Customer, today: string): string | null {
  if (c.no_texts) return null;
  const year = (c.texts ?? []).filter((d) => d > addDays(today, -365)).sort();
  if (year.length === 0) return today;
  const rested = addDays(year[year.length - 1], TEXT_GAP);
  const room = year.length >= MAX_TEXTS ? addDays(year[year.length - MAX_TEXTS], 366) : today;
  return [today, rested, room].sort()[2];
}

export interface Job {
  id: string;
  customer_id: string;
  job_date: string | null;
  material: string | null;
  detail: string | null;
  qty: number | null;
  price: number | null;
  status: "Quoted" | "Scheduled" | "Completed" | "Cancelled";
  paid: boolean;
  payment_method: string | null;
  notes: string | null;
  checkin_48h: "done" | "skip" | null;
  checkin_6mo: "done" | "skip" | null;
  scheduled_at: string | null; // Dallas wall-clock time, e.g. 2026-12-28T10:00:00
  appointment_type: "estimate" | "job" | null;
  request_id: string | null;
  material_cost: number | null;
  labor_hours: number | null;
  other_cost: number | null;
  quote_followup_at: string | null;
  remind_on: string | null; // "ask me again on this date"
  quote_anchor: string | null; // when the quote last became live again
  quote_notes: string | null; // Harrison's notes for writing this job's quote
  crew_note?: string | null; // the only notes the crew sees
  visited_on?: string | null; // a Mulchacho has been out to measure it
  text_draft?: string | null; // a text written for this person, used once
  pay_texts?: string[]; // days he texted them for payment, oldest first
  invoice_key?: string; // the private link to their invoice
  invoice?: boolean | null; // send one with the payment text; null is automatic
  invoice_line?: string | null; // his wording for it
  visit_for?: string | null; // this row is only the estimate visit for that job
  quote_draft: unknown; // the quote being worked on, saved as he types
  created_at: string;
}

export const LABOR_RATE = 20; // dollars per labor hour

export interface Labor { id: string; job_id: string; worker: string; hours: number; rate: number; work_date?: string | null; crew_id?: string | null; paid_at?: string | null }
export interface Expense {
  id: string; expense_date: string | null; vendor: string | null; amount: number;
  category: string | null; job_id: string | null; notes: string | null; receipt_path: string | null;
}
export const EXPENSE_CATEGORIES = ["Rock and mulch", "Soil and sand", "Fuel", "Equipment", "Supplies", "Dump fees", "Other"];

/** Crew hours he hasn't paid for yet, in dollars. */
export const owedOn = (lines: Labor[]) => lines.filter((l) => !l.paid_at).reduce((s, l) => s + Number(l.hours) * Number(l.rate), 0);

/** Crew pay on a job: the named lines if there are any, else the old single hours field. */
export function laborCost(j: Job, lines: Labor[] = []): number {
  if (lines.length > 0) return lines.reduce((s, l) => s + Number(l.hours) * Number(l.rate), 0);
  return (j.labor_hours ?? 0) * LABOR_RATE;
}

/** Profit on a finished job, or null until any cost is filled in. */
export function profit(j: Job, lines: Labor[] = [], expenses: Expense[] = []): { amount: number; margin: number } | null {
  const spent = expenses.reduce((s, e) => s + Number(e.amount), 0);
  if (j.price == null || (j.material_cost == null && j.labor_hours == null && j.other_cost == null && lines.length === 0 && expenses.length === 0)) return null;
  const cost = (j.material_cost ?? 0) + (j.other_cost ?? 0) + spent + laborCost(j, lines);
  return { amount: j.price - cost, margin: j.price > 0 ? (j.price - cost) / j.price : 0 };
}

/** True once he has said what the materials cost (0 counts). Without it any profit figure is a guess, so none is shown. */
export const costed = (j: Job, expenses: Expense[] = []) => j.material_cost != null || expenses.length > 0;

/** Finished, priced jobs since `since` that still have no material cost, newest first. */
export const needCosts = (jobs: Job[], expenses: Expense[], since: string) =>
  jobs.filter((j) => j.status === "Completed" && !j.visit_for && (j.price ?? 0) > 0 && (j.job_date ?? "") >= since && !costed(j, expenses.filter((e) => e.job_id === j.id)))
    .sort((a, b) => (b.job_date ?? "").localeCompare(a.job_date ?? ""));

export const REVIEW_URL = process.env.NEXT_PUBLIC_REVIEW_URL || "https://g.page/r/CQ01tyl1MmVbEBM/review";
/** Share of profit to set aside for income and self-employment tax. An estimate; change it if your accountant says otherwise. */
export const TAX_SET_ASIDE = 0.25;

/** Quotes count as "open" for this many days. After that they are older, unless snoozed. */
export const QUOTE_WINDOW_DAYS = 14;

// No price yet still counts once he has chosen to follow up on it.
/** The visit is over and it has a price, though the crew may still be logging it. */
export const visitQuoted = (j: Job) => j.status === "Quoted" && j.appointment_type === "estimate" && !!j.visited_on && (j.price ?? 0) > 0;
const isQuote = (j: Job) => j.status === "Quoted" && !j.visit_for && ((j.price ?? 0) > 0 || !!j.remind_on || !!j.quote_anchor) && (j.appointment_type !== "estimate" || visitQuoted(j));
export const quoteStart = (j: Job) => j.quote_anchor ?? j.created_at.slice(0, 10);
export const quoteAge = (j: Job, today = todayDallas()) => daysBetween(quoteStart(j), today);
/** Asked, but never got a number. Not a quote yet. */
export const isLead = (j: Job, now = nowDallas()) => j.status === "Quoted" && !j.visit_for && !((j.price ?? 0) > 0) && !(j.scheduled_at && j.scheduled_at > now);
/** What to call an open job on his screens. `made` is its newest quote page, if it has one. */
export function jobLabel(j: Job, made?: { via: string } | null, now = nowDallas()): string {
  if (j.visit_for) return "Estimate visit";
  if (j.status === "Scheduled" && j.appointment_type !== "estimate") return j.scheduled_at ? "Booked" : "Said yes, needs a time";
  if (j.status !== "Quoted" && j.status !== "Scheduled") return j.status === "Cancelled" ? "Lost" : "Done";
  if (j.scheduled_at && j.appointment_type === "estimate" && j.scheduled_at > now) return "Visit set";
  if (!((j.price ?? 0) > 0)) return "Lead, needs a price";
  return made?.via === "saved" ? "Quote made, not sent" : "Quoted";
}
/** Sent in the last two weeks and not snoozed. */
export const isActiveQuote = (j: Job, today = todayDallas()) => isQuote(j) && !j.remind_on && quoteAge(j, today) <= QUOTE_WINDOW_DAYS;
/** Saved to ask again later, such as spring mulch. */
export const isLaterQuote = (j: Job) => isQuote(j) && !!j.remind_on;
/** Over two weeks old with no answer and not snoozed. */
export const isOlderQuote = (j: Job, today = todayDallas()) => isQuote(j) && !j.remind_on && quoteAge(j, today) > QUOTE_WINDOW_DAYS;

/** On the calendar and still ahead of us: a job, or an estimate visit, which stays a quote. */
export const isBooked = (j: Job) => !!j.scheduled_at && (j.status === "Scheduled" || (j.status === "Quoted" && j.appointment_type === "estimate"));
/** Waiting on a price: a visit is over, or they asked and nothing else would bring them back up. */
export const needsPrice = (j: Job, now = nowDallas()) => {
  if (j.visit_for || j.price != null || (j.status !== "Quoted" && j.status !== "Scheduled")) return false;
  if (j.scheduled_at) return j.appointment_type === "estimate" && j.scheduled_at <= now;
  if (j.status !== "Quoted" || (j.remind_on && j.remind_on > now.slice(0, 10))) return false;
  return !!j.visited_on || (!j.remind_on && !j.quote_anchor);
};

/** One thing on Harrison's checklist. */
export interface Todo {
  id: string; what: string; due_on: string | null; due_time: string | null; customer_id: string | null; customer: string | null;
  by_jarvis: boolean; done_at: string | null; created_at: string;
}

export type FollowUpKind = "quote" | "48h" | "6mo" | "annual";

export interface FollowUp {
  key: string;
  kind: FollowUpKind;
  due: string; // yyyy-mm-dd
  days: number; // negative = overdue
  customer: Customer;
  job: Job | null; // the job it is about
}

export const KIND_LABEL: Record<FollowUpKind, string> = {
  quote: "Quote follow-up",
  "48h": "48-hour check-in",
  "6mo": "6-month check-in",
  annual: "Annual check-in",
};

const DAY = 86_400_000;

/** Today in Dallas as yyyy-mm-dd, so "due today" doesn't flip at 7pm. */
export function todayDallas(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
}

const toUtc = (d: string) => Date.parse(d + "T00:00:00Z");
const fmt = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function addDays(d: string, n: number) {
  return fmt(toUtc(d) + n * DAY);
}

export function addMonths(d: string, n: number) {
  const t = new Date(toUtc(d));
  const day = t.getUTCDate();
  t.setUTCDate(1);
  t.setUTCMonth(t.getUTCMonth() + n);
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  t.setUTCDate(Math.min(day, last));
  return t.toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string) {
  return Math.round((toUtc(to) - toUtc(from)) / DAY);
}

/** A check-in waits when the person has had a text too recently or too often. */
const later = (due: string, ok: string | null, today: string) => (ok && ok > today && ok > due ? ok : due);

/** Everything that still needs a call or text, soonest first. */
export function buildFollowUps(customers: Customer[], jobs: Job[], today = todayDallas()): FollowUp[] {
  const byId = new Map(customers.map((c) => [c.id, c]));
  const out: FollowUp[] = [];

  for (const j of jobs) {
    if (j.status !== "Completed" || !j.job_date) continue;
    const c = byId.get(j.customer_id);
    if (!c || c.no_texts) continue;
    if (!j.checkin_48h) {
      const due = addDays(j.job_date, 2);
      out.push({ key: `${j.id}:48h`, kind: "48h", due, days: daysBetween(today, due), customer: c, job: j });
    }
    if (!j.checkin_6mo) {
      const due = later(addMonths(j.job_date, 6), nextTextDay(c, today), today);
      out.push({ key: `${j.id}:6mo`, kind: "6mo", due, days: daysBetween(today, due), customer: c, job: j });
    }
  }

  // Quotes: a saved reminder comes back on its date. Otherwise nudge 3 days after sending,
  // then every 5 days, but only while the quote is inside its two-week window.
  for (const j of jobs) {
    if (!isQuote(j)) continue;
    const c = byId.get(j.customer_id);
    if (!c || c.no_texts) continue;
    let due: string;
    if (j.remind_on) due = j.remind_on;
    else {
      if (quoteAge(j, today) > QUOTE_WINDOW_DAYS) continue;
      due = j.quote_followup_at && j.quote_followup_at >= quoteStart(j) ? addDays(j.quote_followup_at, 5) : addDays(quoteStart(j), 3);
    }
    out.push({ key: `${j.id}:quote`, kind: "quote", due, days: daysBetween(today, due), customer: c, job: j });
  }

  // Annual: every past customer, every year, whether or not they bought again.
  for (const c of customers) {
    if (c.no_texts) continue;
    const done = jobs.filter((j) => j.customer_id === c.id && j.status === "Completed" && j.job_date);
    if (done.length === 0) continue;
    const first = done.map((j) => j.job_date as string).sort()[0];
    const last = done.map((j) => j.job_date as string).sort().at(-1) as string;
    const anchor = c.last_annual_checkin && c.last_annual_checkin > first ? c.last_annual_checkin : first;
    const due = later(addMonths(anchor, 12), nextTextDay(c, today), today);
    const latest = done.find((j) => j.job_date === last) ?? done[0];
    out.push({ key: `${c.id}:annual`, kind: "annual", due, days: daysBetween(today, due), customer: c, job: latest });
  }

  return out.sort((a, b) => a.due.localeCompare(b.due));
}

export const firstName = (name: string) =>
  name.replace(/\(.*?\)/g, "").trim().split(/\s+/)[0] || name;

/** "Hi Ann," when we know a real first name, otherwise just "Hi,". */
export function greeting(name: string): string {
  const clean = name.replace(/\(.*?\)/g, "").trim();
  if (/^(mr|mrs|ms|dr)\.?\s/i.test(clean)) return `Hi ${clean},`;
  const first = clean.split(/\s+/)[0] ?? "";
  if (/^(unnamed|unknown)$/i.test(first) || first.replace(/\W/g, "").length < 2) return "Hi,";
  return `Hi ${first},`;
}

/** What we did for them, in a few words a customer would recognize. */
function whatWeDid(job: Job | null): string {
  if (!job) return "your project";
  // Imported ledger notes are bookkeeping, not something to say to a customer.
  if (/^\[\w+ import/.test(job.notes ?? "")) return job.material === "Mulch" ? "mulch" : job.material === "Rock" ? "rock" : "yard work";
  const text = (job.detail || job.material || "").replace(/\s*\(.*?\)/g, "").split(",")[0].trim();
  return text ? text.charAt(0).toLowerCase() + text.slice(1) : "your project";
}

export function draftMessage(f: FollowUp): string {
  if (f.kind === "quote" && f.job?.text_draft) return f.job.text_draft;
  const did = whatWeDid(f.job);
  const hello = `${greeting(f.customer.name)} this is Harrison with the Mulchachos.`;
  if (f.kind === "quote" && f.job?.remind_on) {
    return `${hello} You asked me about ${did} a while back and said it'd be better later. Is now a good time? I can send a Mulchacho out this week or get you on the schedule.`;
  }
  if (f.kind === "quote") {
    return `${hello} Just following up on the quote for the ${did}. Happy to answer any questions or adjust anything. If you'd like to move forward, I can get you on the schedule.`;
  }
  if (f.kind === "48h") {
    return `${hello} Just checking in on the ${did} we put in. Does everything look good to you? If anything's off, tell me and I'll make it right. If you're happy with it, a quick review would mean a lot to a small local business: ${REVIEW_URL}`;
  }
  if (f.kind === "6mo") {
    return `${hello} It's been about six months since we did your ${did}. How's it holding up? If it needs a top-off or a refresh, I'm happy to stop by and take a look.`;
  }
  const proj = f.customer.future_projects ? ` Last time you mentioned ${f.customer.future_projects.replace(/\.$/, "").toLowerCase()}, so I wanted to see how that's going.` : "";
  return `${hello} It's been about a year since we did your ${did}.${proj} If the beds could use a refresh this season, I'd be glad to take a look.`;
}

/** The whole text. The price is Harrison's to change, or leave blank to say nothing about it. */
export const reorderText = (p: { opener: string; mulch: boolean }, price: number | null) =>
  p.opener + (p.mulch && price ? ` It would be $${price.toLocaleString("en-US")}, delivered and spread.` : "") + " I can get you on the schedule.";

/** Where customers send Zelle. */
export const ZELLE = "214-708-7503";
/** Days to wait after asking for payment before a friendly reminder. */
export const PAY_WAIT = 3;
export const lastAsked = (j: Job) => j.pay_texts?.at(-1) ?? null;
/** He asked, it has been a few days, and it still isn't marked paid. */
export const payLate = (j: Job, today = todayDallas()) => { const d = lastAsked(j); return !!d && daysBetween(d, today) >= PAY_WAIT; };
/** The text that asks for payment: the total the first time, a friendly reminder after that. */
export function payText(name: string, j: Job, invoice?: string | null): string {
  const hello = `${greeting(name)} this is Harrison with the Mulchachos.`;
  const total = exact(Number(j.price));
  const link = invoice ? ` Here's your invoice: ${invoice}` : "";
  return lastAsked(j)
    ? `${hello} Just a friendly reminder about the ${total} for your ${whatFor(j)}. You can Zelle it to ${ZELLE} whenever you get a minute. If you already sent it, thank you and ignore this!${link}`
    : `${hello} Your ${whatFor(j)} is all finished. The total is ${total}, and you can Zelle it to ${ZELLE}. If you'd rather pay another way, just let me know. Thank you!${link}`;
}
const whatFor = (j: Job) => (/mulch/i.test(j.material ?? "") ? "mulch" : /rock|gravel|stone/i.test(j.material ?? "") ? "rock" : "project");

/** Dallas wall-clock time, written the way scheduled_at is. */
export const nowDallas = () => new Date().toLocaleString("sv-SE", { timeZone: "America/Chicago" }).replace(" ", "T");

export function smsHref(phone: string | null, body: string) {
  if (!phone) return null;
  const digits = phone.replace(/[^\d+]/g, "");
  return `sms:${digits}&body=${encodeURIComponent(body)}`;
}

/** Pay, to the cent when there are any. */
export const exact = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: Math.abs(n - Math.round(n)) < 0.005 ? 0 : 2, maximumFractionDigits: 2 });
export const money = (n: number | null | undefined) =>
  n == null
    ? "—"
    : n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

export function when(days: number) {
  if (days < -1) return `${-days} days overdue`;
  if (days === -1) return "1 day overdue";
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  if (days <= 7) return `Due in ${days} days`;
  if (days <= 60) return `In ${Math.round(days / 7)} weeks`;
  return `In ${Math.round(days / 30)} months`;
}

/** "2026-12-28T10:00:00" -> parts, read as plain wall-clock time. */
export function wallParts(at: string) {
  const [d, t = "00:00"] = at.split("T");
  return { date: d, time: t.slice(0, 5) };
}

export function timeLabel(at: string) {
  const { date, time } = wallParts(at);
  const [h, m] = time.split(":").map(Number);
  const hr = ((h + 11) % 12) + 1;
  return `${hr}${m ? ":" + String(m).padStart(2, "0") : ""} ${h < 12 ? "AM" : "PM"}`;
}

export function dayLabel(date: string, today = todayDallas()) {
  const diff = daysBetween(today, date);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  return new Date(date + "T12:00:00Z").toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export const mapsHref = (address: string | null) =>
  address ? `https://maps.apple.com/?q=${encodeURIComponent(address)}` : null;
