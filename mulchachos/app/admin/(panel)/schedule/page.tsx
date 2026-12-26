import Link from "next/link";
import { supabaseServer } from "@/lib/supabase-server";
import { setAppointment } from "../../tracker-actions";
import {
  dayLabel,
  mapsHref,
  money,
  timeLabel,
  todayDallas,
  wallParts,
  type Customer,
  type Job,
} from "@/lib/tracker";

export const dynamic = "force-dynamic";

const MONO = "font-[family-name:var(--font-mono)]";
const DISPLAY = "font-[family-name:var(--font-display)]";
const input =
  "w-full rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3 py-2.5 text-sm focus:border-[var(--clay)] focus:outline-none";

export default async function SchedulePage() {
  const sb = await supabaseServer();
  const [{ data: c }, { data: j }] = await Promise.all([
    sb.from("crm_customers").select("*"),
    sb.from("crm_jobs").select("*"),
  ]);
  const customers = new Map(((c ?? []) as Customer[]).map((x) => [x.id, x]));
  const jobs = (j ?? []) as Job[];
  const today = todayDallas();

  const booked = jobs
    .filter((x) => x.scheduled_at && x.status !== "Cancelled" && wallParts(x.scheduled_at).date >= today)
    .sort((a, b) => (a.scheduled_at as string).localeCompare(b.scheduled_at as string));

  const days = new Map<string, Job[]>();
  for (const x of booked) {
    const d = wallParts(x.scheduled_at as string).date;
    days.set(d, [...(days.get(d) ?? []), x]);
  }

  // Requests and quotes that don't have a time yet.
  const needs = jobs
    .filter((x) => !x.scheduled_at && (x.status === "Quoted" || x.status === "Scheduled"))
    .sort((a, b) => (b.price ? 1 : 0) - (a.price ? 1 : 0) || (a.price ? 0 : 1));

  const estimates = booked.filter((x) => x.appointment_type === "estimate").length;

  return (
    <main className="mx-auto max-w-2xl px-5 py-8">
      <h1 className={DISPLAY + " text-3xl font-extrabold tracking-tight"}>Schedule</h1>
      <p className="mt-2 text-[var(--ink-soft)]">
        {booked.length === 0
          ? "Nothing on the calendar yet."
          : `${booked.length} coming up, ${estimates} of them estimates.`}
      </p>

      {[...days.entries()].map(([date, items]) => (
        <section key={date} className="mt-8">
          <h2 className={DISPLAY + " text-lg font-extrabold"}>
            {dayLabel(date, today)}
            {dayLabel(date, today) === "Today" || dayLabel(date, today) === "Tomorrow" ? (
              <span className={MONO + " ml-2 text-xs font-normal text-[var(--muted)]"}>
                {new Date(date + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}
              </span>
            ) : null}
          </h2>
          <ul className="mt-3 space-y-3">
            {items.map((x) => {
              const cu = customers.get(x.customer_id);
              const map = mapsHref(cu?.address ?? null);
              const isEst = x.appointment_type === "estimate";
              return (
                <li key={x.id} className={"rounded-xl border border-l-4 p-4 " + (isEst ? "border-[var(--line)] border-l-[var(--rose)]" : "border-[var(--line)] border-l-[var(--clay)]")}>
                  <div className="flex items-baseline justify-between gap-3">
                    <p className={MONO + " text-lg font-semibold"}>{timeLabel(x.scheduled_at as string)}</p>
                    <span className="rounded-full bg-[var(--paper-deep)] px-2.5 py-1 text-xs text-[var(--clay-deep)]">
                      {isEst ? "Estimate" : "Job"}
                    </span>
                  </div>
                  <Link href={`/admin/clients/${x.customer_id}`} className="mt-1 block text-lg font-semibold hover:text-[var(--clay)]">
                    {cu?.name ?? "Unknown"}
                  </Link>
                  <p className="text-sm text-[var(--ink-soft)]">{[x.material, x.detail].filter(Boolean).join(": ")}</p>
                  {x.price ? <p className={MONO + " tnum mt-1 text-sm"}>{money(x.price)}</p> : null}
                  <div className="mt-3 flex flex-wrap gap-2 text-sm">
                    {map && <a href={map} className="rounded-lg border border-[var(--line-strong)] px-3.5 py-2">{cu?.address}</a>}
                    {cu?.phone && <a href={`tel:${cu.phone}`} className="rounded-lg border border-[var(--line-strong)] px-3.5 py-2">Call</a>}
                  </div>
                  <details className="mt-3">
                    <summary className="cursor-pointer text-sm text-[var(--clay)]">Reschedule or add the estimate price</summary>
                    <Slot job={x} />
                  </details>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      <section className="mt-12">
        <h2 className={DISPLAY + " text-lg font-extrabold"}>Needs a time</h2>
        <p className="mt-1 text-sm text-[var(--muted)]">New requests and open quotes. Pick a time to move one onto the calendar.</p>
        {needs.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-[var(--line-strong)] p-6 text-center text-[var(--muted)]">Everything has a time.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {needs.map((x) => {
              const cu = customers.get(x.customer_id);
              return (
                <li key={x.id} className="rounded-xl border border-[var(--line)] p-4">
                  <div className="flex items-baseline justify-between gap-3">
                    <Link href={`/admin/clients/${x.customer_id}`} className="font-semibold hover:text-[var(--clay)]">{cu?.name ?? "Unknown"}</Link>
                    <span className={MONO + " tnum text-sm text-[var(--muted)]"}>{x.price ? money(x.price) : "no price yet"}</span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-sm text-[var(--ink-soft)]">{[x.material, x.detail].filter(Boolean).join(": ")}</p>
                  <details className="mt-2">
                    <summary className="cursor-pointer text-sm text-[var(--clay)]">Schedule it</summary>
                    <Slot job={x} />
                  </details>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}

function Slot({ job }: { job: Job }) {
  return (
    <form action={setAppointment} className="mt-3 grid gap-3">
      <input type="hidden" name="job_id" value={job.id} />
      <input type="hidden" name="customer_id" value={job.customer_id} />
      <div className="grid gap-3 sm:grid-cols-2">
        <input name="scheduled_at" type="datetime-local" defaultValue={job.scheduled_at?.slice(0, 16) ?? ""} className={input} />
        <select name="appointment_type" defaultValue={job.appointment_type ?? (job.price ? "job" : "estimate")} className={input}>
          <option value="estimate">Estimate visit</option>
          <option value="job">Job</option>
        </select>
      </div>
      <input name="price" type="number" step="0.01" min="0" placeholder={job.price ? `Price (now ${job.price})` : "Estimate price, if you have it"} className={input} />
      <div className="flex items-center gap-4">
        <button className="rounded-lg bg-[var(--clay)] px-5 py-3 font-medium text-white">Save</button>
        {job.scheduled_at && <span className="text-xs text-[var(--muted)]">Clear the time and save to take it off the calendar.</span>}
      </div>
    </form>
  );
}
