import { STAGES, type Relationship } from "@/lib/lifecycle";
import { addDays, money, when, type Customer, type Job } from "@/lib/tracker";

const day = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

/** The whole relationship at a glance: where they stand, what's next, and how it got here. */
export default function Timeline({ customer, jobs, rel }: { customer: Customer; jobs: Job[]; rel: Relationship }) {
  const stage = STAGES.find((s) => s.id === rel.stage)!;
  const events: { d: string; text: string; tone?: "good" | "bad" }[] = [];
  for (const j of jobs) {
    if (j.visit_for) { if (j.scheduled_at) events.push({ d: j.scheduled_at.slice(0, 10), text: "Estimate visit" }); continue; }
    if (j.visited_on) events.push({ d: j.visited_on, text: "Estimate visit" });
    const what = [j.material, j.price != null ? money(j.price) : null].filter(Boolean).join(", ");
    if (j.status === "Completed" && j.job_date) {
      events.push({ d: j.job_date, text: `Job done: ${what}`, tone: "good" });
      if (j.checkin_48h === "done") events.push({ d: addDays(j.job_date, 2), text: "Checked in after the job" });
    } else if (j.status === "Cancelled") events.push({ d: j.created_at.slice(0, 10), text: `Didn't go ahead: ${what}`, tone: "bad" });
    else if (j.status === "Quoted") events.push({ d: j.created_at.slice(0, 10), text: j.price ? `Quoted: ${what}` : "Reached out" });
    else if (j.status === "Scheduled") events.push({ d: j.scheduled_at?.slice(0, 10) ?? j.job_date ?? j.created_at.slice(0, 10), text: `Booked: ${what}` });
    if (j.status === "Quoted" && j.scheduled_at && j.appointment_type === "estimate") events.push({ d: j.scheduled_at.slice(0, 10), text: "Estimate visit booked" });
  }
  events.sort((a, b) => b.d.localeCompare(a.d));

  return (
    <section className="mt-5 rounded-xl border border-[var(--line)]">
      <div className="flex items-start justify-between gap-4 p-4">
        <div>
          <p className="font-bold">{stage.name}</p>
          <p className="text-sm text-[var(--muted)]">{stage.about}</p>
        </div>
        <p className="text-right text-sm text-[var(--muted)]">
          {rel.jobs > 0 && <><b className="text-base text-[var(--ink)]">{money(rel.spent)}</b><br />{rel.jobs} {rel.jobs === 1 ? "job" : "jobs"}{rel.first ? ` since ${rel.first.slice(0, 4)}` : ""}</>}
        </p>
      </div>
      {rel.next && (
        <div className="flex items-center justify-between gap-3 border-t border-[var(--line)] p-4">
          <p className="text-sm">
            <span className="text-[var(--muted)]">Next: </span>{rel.next.label}
            {rel.next.days != null && <span className={"ml-2 " + (rel.next.days < 0 ? "text-[var(--danger)]" : rel.next.days <= 7 ? "text-[var(--amber)]" : "text-[var(--muted)]")}>{when(rel.next.days).replace(/^Due /, "")}</span>}
          </p>
          {rel.next.sms && <a href={rel.next.sms} className="shrink-0 rounded-lg bg-[var(--clay)] px-4 py-2.5 text-sm font-medium text-white">Text</a>}
        </div>
      )}
      {events.length > 0 && (
        <ol className="space-y-3 border-t border-[var(--line)] p-4">
          {events.slice(0, 12).map((e, i) => (
            <li key={i} className="flex gap-3 text-sm">
              <i className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ background: e.tone === "good" ? "var(--success)" : e.tone === "bad" ? "var(--danger)" : "var(--line-strong)" }} />
              <span className="flex-1">{e.text}</span>
              <span className="shrink-0 text-[var(--muted)]">{day(e.d)}</span>
            </li>
          ))}
        </ol>
      )}
      {customer.future_projects && <p className="border-t border-[var(--line)] p-4 text-sm"><span className="text-[var(--muted)]">Mentioned: </span>{customer.future_projects}</p>}
    </section>
  );
}
