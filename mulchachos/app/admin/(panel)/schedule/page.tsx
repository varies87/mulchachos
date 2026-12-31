import Link from "next/link";
import { getCustomers, getJobs, getSb } from "@/lib/admin-data";
import AssignCrew from "@/components/admin/AssignCrew";
import { busyOn, busyTime, type Busy } from "@/lib/busy";
import { crewState, type ClockRow, type CrewMember, type CrewState, type JobCrew } from "@/lib/crew";
import JobActions from "@/components/admin/JobActions";
import CustomerPicker from "@/components/admin/CustomerPicker";
import { createAppointment, setAppointment } from "../../tracker-actions";
import {
  addDays,
  dayLabel,
  isActiveQuote,
  isBooked,
  jobLabel,
  greeting,
  mapsHref,
  smsHref,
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

const dow = (d: string) => new Date(d + "T12:00:00Z").getUTCDay();
const short = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
const dayNum = (d: string) => Number(d.slice(8));
const longDate = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });

export default async function SchedulePage({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  const { d: dParam } = await searchParams;
  const sb = await getSb();
  const [customerList, jobs, { data: crewRows }, { data: onJobs }, { data: phones }, { data: busyRows }, { data: clockRows }, { data: sentRows }] = await Promise.all([
    getCustomers(), getJobs(),
    sb.from("crm_crew").select("*").eq("active", true).order("name"),
    sb.from("crm_job_crew").select("*"),
    sb.from("crm_crew_push").select("crew_id"),
    sb.from("crm_crew_busy").select("*"),
    sb.from("crm_crew_clock").select("job_id,crew_id,in_at,out_at").gte("in_at", addDays(todayDallas(), -14)),
    sb.from("crm_crew_reports").select("job_id,crew_id,visit").is("approved_at", null),
  ]);
  const crew = (crewRows ?? []) as CrewMember[];
  const notified = (phones ?? []).map((p) => p.crew_id as string);
  const busy = (busyRows ?? []) as Busy[];
  const busyFor = (id: string) => busy.filter((b) => b.crew_id === id);
  const states = (id: string) => Object.fromEntries(((onJobs ?? []) as JobCrew[]).filter((a) => a.job_id === id).map((a) => [a.crew_id, crewState(a, (clockRows ?? []) as ClockRow[])]));
  const sentBy = (id: string) => (sentRows ?? []).filter((r) => r.job_id === id).map((r) => crew.find((c) => c.id === r.crew_id)?.name.split(/\s+/)[0] ?? "The crew");
  const assigned = (id: string) => ((onJobs ?? []) as JobCrew[]).filter((a) => a.job_id === id).map((a) => a.crew_id);
  const customers = new Map(customerList.map((x) => [x.id, x]));
  const today = todayDallas();
  const selected = dParam && /^\d{4}-\d{2}-\d{2}$/.test(dParam) ? dParam : today;

  const booked = jobs
    .filter((x) => x.scheduled_at && x.status !== "Cancelled")
    .sort((a, b) => (a.scheduled_at as string).localeCompare(b.scheduled_at as string));
  const onDay = (d: string) => booked.filter((x) => wallParts(x.scheduled_at as string).date === d);

  const weekStart = addDays(selected, -dow(selected));
  const week = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const items = onDay(selected);
  const outOn = (d: string) => crew.flatMap((c) => {
    const list = busyOn(busyFor(c.id), d);
    return list.length ? [`${c.name.split(/\s+/)[0]} ${[...new Set(list.map(busyTime))].join(" and ")}`] : [];
  });
  const out = outOn(selected);
  // Who can't work over the next seven days, or over the week he's looking at.
  const from = week.includes(today) ? today : weekStart;
  const away = Array.from({ length: 7 }, (_, i) => addDays(from, i)).map((d) => ({ d, who: outOn(d) })).filter((x) => x.who.length > 0);
  const upcoming = booked.filter((x) => wallParts(x.scheduled_at as string).date > selected).slice(0, 8);

  // Things that still need a time: scheduled jobs with no slot, and open quotes from the last two weeks.
  const needs = jobs
    .filter((x) => !x.scheduled_at && (x.status === "Scheduled" || isActiveQuote(x, today)))
    .sort((a, b) => Number(b.status === "Scheduled") - Number(a.status === "Scheduled") || (b.price ? 1 : 0) - (a.price ? 1 : 0));

  return (
    <main className="mx-auto max-w-2xl px-5 py-8">
      <div className="flex items-end justify-between gap-3">
        <h1 className={DISPLAY + " text-3xl font-extrabold tracking-tight"}>Schedule</h1>
        <div className="flex items-center gap-1 text-sm">
          <Link href={`/admin/schedule?d=${addDays(selected, -7)}`} aria-label="Previous week" className="rounded-lg border border-[var(--line)] px-3 py-2">←</Link>
          <Link href="/admin/schedule" className="rounded-lg border border-[var(--line)] px-3 py-2">Today</Link>
          <Link href={`/admin/schedule?d=${addDays(selected, 7)}`} aria-label="Next week" className="rounded-lg border border-[var(--line)] px-3 py-2">→</Link>
        </div>
      </div>

      <p className="mt-3 flex items-center gap-4 text-xs text-[var(--muted)]">
        <span className="flex items-center gap-1.5"><i className="inline-block h-2.5 w-2.5 rounded-full bg-[var(--amber)]" /> Estimate</span>
        <span className="flex items-center gap-1.5"><i className="inline-block h-2.5 w-2.5 rounded-full bg-[var(--clay)]" /> Job</span>
        <span className="flex items-center gap-1.5"><i className="inline-block h-0.5 w-3 rounded-full bg-[var(--danger)]" /> Crew busy</span>
      </p>

      {/* The week */}
      <div className="mt-4 grid grid-cols-7 gap-1.5">
        {week.map((d) => {
          const list = onDay(d);
          const est = list.filter((x) => x.appointment_type === "estimate").length;
          const job = list.length - est;
          const on = d === selected;
          const off = outOn(d).length;
          return (
            <Link
              key={d}
              href={`/admin/schedule?d=${d}`}
              className={"flex flex-col items-center rounded-xl border px-1 py-2.5 " + (on ? "border-[var(--clay)] bg-[var(--clay)] text-white" : d === today ? "border-[var(--clay)]" : "border-[var(--line)] bg-[var(--paper-warm)]")}
            >
              <span className="text-[10px] uppercase tracking-wider opacity-80">{short(d)}</span>
              <span className={MONO + " mt-0.5 text-lg font-semibold"}>{dayNum(d)}</span>
              <span className="mt-1 flex h-2 items-center gap-1">
                {est > 0 && <i className="inline-block h-2 w-2 rounded-full bg-[var(--amber)]" />}
                {job > 0 && <i className={"inline-block h-2 w-2 rounded-full " + (on ? "bg-[var(--on-clay)]" : "bg-[var(--clay)]")} />}
              </span>
              <span className="mt-1 h-0.5 w-4 rounded-full" style={{ background: off ? "var(--danger)" : "transparent" }}>{off > 0 && <span className="sr-only">{off} busy</span>}</span>
            </Link>
          );
        })}
      </div>

      <section className="mt-5 rounded-xl border border-[var(--line)] px-4 py-3">
        <h2>Who&apos;s busy</h2>
        {away.length === 0 ? (
          <p className="mt-1 text-sm text-[var(--muted)]">Nobody has blocked off time {from === today ? "in the next 7 days" : "this week"}.</p>
        ) : (
          <ul className="mt-1 divide-y divide-[var(--line)]">
            {away.map(({ d, who }) => (
              <li key={d}>
                <Link href={`/admin/schedule?d=${d}`} className="flex min-h-11 items-baseline gap-3 py-2.5 text-sm">
                  <span className="w-20 shrink-0 text-[var(--muted)]">{d === today ? "Today" : `${short(d)} ${dayNum(d)}`}</span>
                  <span className="min-w-0 flex-1">{who.map((w) => <span key={w} className="block">{w}</span>)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <details className="mt-5 rounded-xl border border-[var(--line)] p-4">
        <summary className="cursor-pointer list-none font-medium text-[var(--clay)] [&::-webkit-details-marker]:hidden">+ Add to the schedule</summary>
        <AddForm customers={customerList} date={selected} />
      </details>

      <section className="mt-8">
        <h2 className={DISPLAY + " text-lg font-extrabold"}>
          {longDate(selected)}
          {selected === today && <span className="ml-2 text-xs font-normal text-[var(--clay)]">Today</span>}
        </h2>
        {out.length > 0 && <p className="mt-1.5 text-sm text-[var(--amber)]">Busy: {out.join(" · ")}</p>}
        {items.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-[var(--line-strong)] p-6 text-center text-[var(--muted)]">Nothing booked.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {items.map((x) => (
              <Appt key={x.id} x={x} cu={customers.get(x.customer_id)} crew={crew} on={assigned(x.id)} notified={notified} busy={busy} state={states(x.id)} sent={sentBy(x.id)} />
            ))}
          </ul>
        )}
      </section>

      {upcoming.length > 0 && (
        <section className="mt-10">
          <h2 className={DISPLAY + " text-lg font-extrabold"}>Coming up</h2>
          <ul className="mt-3 space-y-2">
            {upcoming.map((x) => {
              const d = wallParts(x.scheduled_at as string).date;
              const est = x.appointment_type === "estimate";
              return (
                <li key={x.id}>
                  <Link href={`/admin/schedule?d=${d}`} className="flex items-center gap-3 rounded-xl border border-[var(--line)] px-4 py-3">
                    <i className={"inline-block h-2.5 w-2.5 shrink-0 rounded-full " + (est ? "bg-[var(--amber)]" : "bg-[var(--clay)]")} />
                    <span className="min-w-0 flex-1 truncate">{customers.get(x.customer_id)?.name ?? "Unknown"}</span>
                    <span className={MONO + " shrink-0 text-xs text-[var(--muted)]"}>{dayLabel(d, today)} · {timeLabel(x.scheduled_at as string)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section id="needs" className="mt-12 scroll-mt-20">
        <h2 className={DISPLAY + " text-lg font-extrabold"}>Needs a time</h2>
        <p className="mt-1 text-sm text-[var(--muted)]">People who said yes come first, then quotes from the last two weeks.</p>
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
                  <p className={"mt-1 text-xs font-medium " + (x.status === "Scheduled" ? "text-[var(--success)]" : "text-[var(--muted)]")}>{x.status === "Scheduled" ? "Said yes" : jobLabel(x)}</p>
                  <p className="mt-1 line-clamp-2 text-sm text-[var(--ink-soft)]">{[x.material, x.detail].filter(Boolean).join(": ")}</p>
                  <details className="mt-2">
                    <summary className="cursor-pointer text-sm text-[var(--clay)]">Schedule it</summary>
                    <Slot job={x} />
                  </details>
                  <JobActions job={x} />
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}

function Appt({ x, cu, crew, on, notified, busy, state, sent }: { x: Job; cu?: Customer; crew: CrewMember[]; on: string[]; notified: string[]; busy: Busy[]; state: Record<string, CrewState>; sent: string[] }) {
  const map = mapsHref(cu?.address ?? null);
  const isEst = x.appointment_type === "estimate";
  return (
    <li className={"rounded-xl border border-l-4 p-4 " + (isEst ? "border-[var(--line)] border-l-[var(--amber)]" : "border-[var(--line)] border-l-[var(--clay)]")}>
      <div className="flex items-baseline justify-between gap-3">
        <p className={MONO + " text-lg font-semibold"}>{timeLabel(x.scheduled_at as string)}</p>
        <span className={"rounded-full px-2.5 py-1 text-xs " + (isEst ? "bg-[var(--amber-bg)] text-[var(--amber)]" : "bg-[var(--paper-deep)] text-[var(--clay-deep)]")}>
          {isEst ? "Estimate" : "Job"}
        </span>
      </div>
      <Link href={`/admin/clients/${x.customer_id}`} className="mt-1 block text-lg font-semibold hover:text-[var(--clay)]">
        {cu?.name ?? "Unknown"}
      </Link>
      <p className="text-sm text-[var(--ink-soft)]">{[x.material, x.detail].filter(Boolean).join(": ")}</p>
      {x.price ? <p className={MONO + " tnum mt-1 text-sm"}>{money(x.price)}</p> : null}
      {sent.length > 0 && (
        <Link href={`/admin/clients/${x.customer_id}`} className="mt-3 flex items-center justify-between gap-3 rounded-lg bg-[var(--success-bg)] px-3.5 py-3 text-sm font-medium text-[var(--success)]">
          <span>{sent.join(" and ")} finished. See what {sent.length > 1 ? "they" : "he"} sent.</span><span aria-hidden="true">→</span>
        </Link>
      )}
      <div className="mt-3 flex flex-wrap gap-2 text-sm">
        {map && <a href={map} className="rounded-lg border border-[var(--line-strong)] px-3.5 py-2">{cu?.address}</a>}
        {cu?.phone && <a href={`tel:${cu.phone}`} className="rounded-lg border border-[var(--line-strong)] px-3.5 py-2">Call</a>}
        {cu?.phone && <a href={smsHref(cu.phone, `${greeting(cu.name)} this is Harrison with the Mulchachos. Just confirming ${isEst ? "our estimate visit" : "your job"} for ${dayLabel(wallParts(x.scheduled_at as string).date)} at ${timeLabel(x.scheduled_at as string)}. Does that still work?`) ?? undefined} className="rounded-lg border border-[var(--line-strong)] px-3.5 py-2">Confirm by text</a>}
        {cu?.phone && <a href={smsHref(cu.phone, `${greeting(cu.name)} this is Harrison with the Mulchachos. We're on our way!`) ?? undefined} className="rounded-lg border border-[var(--line-strong)] px-3.5 py-2">On our way</a>}
      </div>
      {isBooked(x) && <AssignCrew job={x} cu={cu} crew={crew} on={on} notified={notified} busy={busy} state={state} />}
      {!isEst && sent.length === 0 && <JobActions job={x} />}
      <details className="mt-3">
        <summary className="cursor-pointer text-sm text-[var(--clay)]">{x.visit_for ? "Reschedule the visit" : isEst ? "Reschedule, or book the job" : "Reschedule"}</summary>
        <Slot job={x} />
      </details>
    </li>
  );
}

function AddForm({ customers, date }: { customers: Customer[]; date: string }) {
  return (
    <form action={createAppointment} className="mt-4 grid gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <select name="appointment_type" defaultValue="estimate" className={input}>
          <option value="estimate">Estimate visit</option>
          <option value="job">Job</option>
        </select>
        <input name="scheduled_at" type="datetime-local" required defaultValue={date + "T09:00"} className={input} />
      </div>
      <CustomerPicker people={customers.map((x) => ({ id: x.id, name: x.name, phone: x.phone, address: x.address }))} className={input} />
      <div className="grid gap-3 sm:grid-cols-2">
        <input name="phone" type="tel" placeholder="Phone (new person)" className={input} />
        <input name="address" placeholder="Address, if it isn't saved yet" className={input} />
      </div>
      <input name="material" placeholder="What for (mulch, rock, soil…)" className={input} />
      <div className="grid gap-3 sm:grid-cols-2">
        <input name="detail" placeholder="Notes" className={input} />
        <input name="price" type="number" step="0.01" min="0" placeholder="Price, if you have one" className={input} />
      </div>
      <button className="rounded-lg bg-[var(--clay)] px-5 py-3 font-medium text-white">Add to schedule</button>
    </form>
  );
}

function Slot({ job }: { job: Job }) {
  return (
    <form action={setAppointment} className="mt-3 grid gap-3">
      <input type="hidden" name="job_id" value={job.id} />
      <input type="hidden" name="customer_id" value={job.customer_id} />
      <div className="grid gap-3 sm:grid-cols-2">
        <input name="scheduled_at" type="datetime-local" defaultValue={job.scheduled_at?.slice(0, 16) ?? ""} className={input} />
        {job.visit_for ? <input type="hidden" name="appointment_type" value="estimate" /> : <select name="appointment_type" defaultValue={job.appointment_type ?? (job.price ? "job" : "estimate")} className={input}>
          <option value="estimate">Estimate visit</option>
          <option value="job">Job</option>
        </select>}
      </div>
      {!job.visit_for && <input name="price" type="number" step="0.01" min="0" placeholder={job.price ? `Price (now ${job.price})` : "Estimate price, if you have it"} className={input} />}
      <div className="flex items-center gap-4">
        <button className="rounded-lg bg-[var(--clay)] px-5 py-3 font-medium text-white">Save</button>
        {job.scheduled_at && <span className="text-xs text-[var(--muted)]">Clear the time and save to take it off the calendar.</span>}
      </div>
    </form>
  );
}
