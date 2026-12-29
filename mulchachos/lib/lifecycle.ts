import { addDays, addMonths, buildFollowUps, daysBetween, draftMessage, greeting, KIND_LABEL, smsHref, todayDallas, type Customer, type FollowUpKind, type Job } from "@/lib/tracker";

// Where each person stands with the company, and what comes next with them.
// Everyone is in exactly one stage. Work in motion wins over history, so a past
// customer with an open quote shows under Quoted, not under Time to return.

export const STAGES = [
  { id: "new", name: "New", about: "Reached out, no price yet" },
  { id: "quoted", name: "Quoted", about: "Has a price, hasn't answered" },
  { id: "booked", name: "Booked", about: "Said yes, job is coming up" },
  { id: "fresh", name: "Just finished", about: "Done in the last month" },
  { id: "warm", name: "Recent", about: "Last job 1 to 9 months ago" },
  { id: "return", name: "Time to return", about: "Last job 9 to 15 months ago" },
  { id: "quiet", name: "Gone quiet", about: "Nothing for over 15 months" },
  { id: "lost", name: "Didn't buy", about: "Asked, but never booked" },
] as const;
export type StageId = (typeof STAGES)[number]["id"];

export interface Relationship {
  stage: StageId;
  jobs: number;
  spent: number;
  first: string | null;
  last: string | null;
  /** The next thing to do with them. days < 0 is overdue, null means no date. */
  next: { label: string; due: string | null; days: number | null; sms: string | null; mark?: { kind: FollowUpKind; jobId: string } } | null;
}

const isMulch = (j: Job) => /mulch/i.test(j.material ?? "");

export function relationships(customers: Customer[], jobs: Job[], today = todayDallas()): Map<string, Relationship> {
  const mine = new Map<string, Job[]>();
  for (const j of jobs) mine.set(j.customer_id, [...(mine.get(j.customer_id) ?? []), j]);
  const touches = new Map<string, ReturnType<typeof buildFollowUps>[number]>();
  for (const f of buildFollowUps(customers, jobs, today)) if (!touches.has(f.customer.id)) touches.set(f.customer.id, f); // soonest first

  const out = new Map<string, Relationship>();
  for (const c of customers) {
    const all = mine.get(c.id) ?? [];
    const done = all.filter((j) => j.status === "Completed").sort((a, b) => (a.job_date ?? "").localeCompare(b.job_date ?? ""));
    const dates = done.map((j) => j.job_date).filter((d): d is string => !!d);
    const last = dates.at(-1) ?? null;
    const booked = all.find((j) => j.status === "Scheduled");
    const open = all.filter((j) => j.status === "Quoted");
    const priced = open.find((j) => (j.price ?? 0) > 0);

    let stage: StageId;
    if (booked) stage = "booked";
    else if (priced) stage = "quoted";
    else if (open.length) stage = "new";
    else if (last) {
      stage = last >= addDays(today, -30) ? "fresh" : last >= addMonths(today, -9) ? "warm" : last >= addMonths(today, -15) ? "return" : "quiet";
    } else if (done.length) stage = "quiet";
    else stage = all.length ? "lost" : "new";

    const hello = `${greeting(c.name)} this is Harrison with Preston Hollow Mulchachos.`;
    const f = touches.get(c.id);
    let next: Relationship["next"] = null;
    if (stage === "booked" && booked) {
      const due = booked.scheduled_at?.slice(0, 10) ?? booked.job_date;
      next = { label: booked.scheduled_at ? "Job booked" : "Set a time", due, days: due ? daysBetween(today, due) : null, sms: null };
    } else if (stage === "new") {
      const reminder = open.find((j) => j.remind_on)?.remind_on ?? null;
      next = reminder
        ? { label: "Ask again", due: reminder, days: daysBetween(today, reminder), sms: smsHref(c.phone, `${hello} You reached out a while back. Is now a good time to get your project going?`) }
        : { label: "Send a price", due: null, days: null, sms: smsHref(c.phone, `${hello} Thanks for reaching out. Is now a good time to talk about your project?`) };
    } else if (f) {
      next = { label: KIND_LABEL[f.kind], due: f.due, days: f.days, sms: smsHref(c.phone, draftMessage(f)), mark: { kind: f.kind, jobId: f.job?.id ?? "" } };
    } else if (stage === "quoted") {
      next = { label: "Quote went cold", due: null, days: null, sms: smsHref(c.phone, `${hello} Are you still thinking about the project we quoted? Happy to adjust anything.`) };
    }
    // Someone overdue to return is worth a text now, even when their yearly date is months away.
    if ((stage === "return" || stage === "quiet") && (!next || (next.days ?? 0) > 0)) {
      const mulch = done.some(isMulch);
      next = {
        label: next ? KIND_LABEL.annual : "Say hello", due: next?.due ?? null, days: next?.days ?? null,
        sms: smsHref(c.phone, `${hello} It's been a while since we did your ${mulch ? "mulch" : "yard"}. How is it looking? If it could use a refresh, I'd be glad to come take a look.`),
      };
    }
    out.set(c.id, { stage, jobs: done.length, spent: done.reduce((s, j) => s + (j.price ?? 0), 0), first: dates[0] ?? null, last, next });
  }
  return out;
}

/** Share of buyers who came back for another job on a different day. */
export function repeatRate(jobs: Job[]): { buyers: number; repeat: number } {
  const days = new Map<string, Set<string>>();
  for (const j of jobs) if (j.status === "Completed") days.set(j.customer_id, (days.get(j.customer_id) ?? new Set()).add(j.job_date ?? j.id));
  return { buyers: days.size, repeat: [...days.values()].filter((d) => d.size > 1).length };
}
