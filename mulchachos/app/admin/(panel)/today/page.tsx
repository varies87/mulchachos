import Link from "next/link";
import { getCustomers, getJobs, getSb } from "@/lib/admin-data";
import PayText from "@/components/admin/PayText";
import CrewDone, { loadCrewDone } from "@/components/admin/CrewDone";
import { busyTime, clashes, type Busy } from "@/lib/busy";
import CrewStatus from "@/components/admin/CrewStatus";
import { getTodos } from "@/lib/todos";
import { isNewRequest } from "@/lib/request-stage";
import NotifyCard from "@/components/crew/NotifyCard";
import { crewState, type ClockRow, type JobCrew } from "@/lib/crew";
import { pushKeys } from "@/lib/crew-push";
import {
  addDays,
  buildFollowUps,
  dayLabel,
  isActiveQuote,
  isBooked,
  needsPrice,
  owedOn,
  exact,
  lastAsked,
  payLate,
  isLaterQuote,
  isOlderQuote,
  quoteAge,
  KIND_LABEL,
  money,
  profit,
  costed,
  TAX_SET_ASIDE,
  timeLabel,
  todayDallas,
  wallParts,
  when,
  type Expense,
  type Labor,
} from "@/lib/tracker";

export const dynamic = "force-dynamic";

const MONO = "font-[family-name:var(--font-mono)]";
const DISPLAY = "font-[family-name:var(--font-display)]";

interface Req { id: string; name: string; address: string | null; material_name: string | null; estimated_total: number | null; created_at: string; site_visit: boolean | null; status: string; phone: string | null; email: string | null }

function ago(iso: string) {
  const mins = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  const d = Math.round(hrs / 24);
  return `${d} ${d === 1 ? "day" : "days"} ago`;
}

export default async function TodayPage() {
  const sb = await getSb();
  const [customers, jobs, { data: req }, { data: lab }, { data: exp }, { count: msgCount }, crewDone, { data: onJobs }, { data: busyRows }, { data: clockRows }, keys, todos] = await Promise.all([
    getCustomers(),
    getJobs(),
    sb.from("estimate_requests").select("id,name,address,material_name,estimated_total,created_at,site_visit,status,phone,email").eq("status", "new").order("created_at", { ascending: false }),
    sb.from("crm_labor").select("*"),
    sb.from("crm_expenses").select("*"),
    sb.from("inquiries").select("id", { count: "exact", head: true }).eq("handled", false),
    loadCrewDone(sb),
    sb.from("crm_job_crew").select("job_id,crew_id,answer,crm_crew!inner(name,active)").eq("crm_crew.active", true),
    sb.from("crm_crew_busy").select("*"),
    sb.from("crm_crew_clock").select("job_id,crew_id,in_at,out_at").gte("in_at", addDays(todayDallas(), -3)),
    pushKeys(sb),
    getTodos(sb),
  ]);
  const labor = (lab ?? []) as Labor[];
  const expenses = (exp ?? []) as Expense[];
  const requests = ((req ?? []) as Req[]).filter((r) => isNewRequest(r, customers, jobs));
  const byId = new Map(customers.map((x) => [x.id, x]));
  const today = todayDallas();
  const tomorrow = addDays(today, 1);

  const agenda = jobs
    .filter((x) => x.scheduled_at && x.status !== "Cancelled" && [today, tomorrow].includes(wallParts(x.scheduled_at).date))
    .sort((a, b) => (a.scheduled_at as string).localeCompare(b.scheduled_at as string));
  const due = buildFollowUps(customers, jobs, today).filter((f) => f.days <= 0).sort((a, b) => a.days - b.days);
  const unpaid = jobs.filter((x) => x.status === "Completed" && !x.paid).sort((a, b) => Number(payLate(b, today)) - Number(payLate(a, today)) || Number(!!lastAsked(a)) - Number(!!lastAsked(b)));
  const unpaidTotal = unpaid.reduce((s, x) => s + (x.price ?? 0), 0);
  const quotes = jobs.filter((x) => isActiveQuote(x, today) && (x.price ?? 0) > 0).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const parked = jobs.filter(isLaterQuote).length + jobs.filter((x) => isOlderQuote(x, today)).length;
  const quoteValue = quotes.reduce((s, x) => s + (x.price ?? 0), 0);
  const crewOwed = owedOn(labor);
  // Not the ones already shown above as a new request or as something the crew sent.
  const shown = new Set([...crewDone.map((d) => d.job.id), ...jobs.filter((x) => requests.some((r) => r.id === x.request_id)).map((x) => x.id)]);
  const asked = (x: (typeof jobs)[number]) => x.visited_on ?? x.scheduled_at ?? x.created_at;
  const toPrice = jobs.filter((x) => needsPrice(x) && !shown.has(x.id)).sort((a, b) => asked(a).localeCompare(asked(b)));
  const needsTime = jobs.filter((x) => !x.scheduled_at && x.status === "Scheduled");

  // Someone on a coming job has blocked off that time.
  const cantMake = (onJobs ?? []).flatMap((o) => {
    const x = jobs.find((j) => j.id === o.job_id);
    if (!x?.scheduled_at || !isBooked(x) || wallParts(x.scheduled_at).date < today) return [];
    const hit = clashes(((busyRows ?? []) as Busy[]).filter((b) => b.crew_id === o.crew_id), x.scheduled_at)[0];
    return hit || o.answer === "out" ? [{ job: x, said: o.answer === "out", who: (o.crm_crew as unknown as { name: string }).name.split(/\s+/)[0], hit }] : [];
  }).sort((a, b) => a.job.scheduled_at!.localeCompare(b.job.scheduled_at!));

  // This month, Dallas time.
  const month = today.slice(0, 7);
  const monthDone = jobs.filter((x) => x.status === "Completed" && x.job_date?.startsWith(month));
  const monthRevenue = monthDone.reduce((s, x) => s + (x.price ?? 0), 0);
  // Profit only counts jobs where he entered what the materials cost. Nothing is guessed.
  const priced = monthDone.filter((x) => (x.price ?? 0) > 0);
  const real = priced.filter((x) => costed(x, expenses.filter((q) => q.job_id === x.id)));
  const missing = priced.length - real.length;
  const profits = real
    .map((x) => profit(x, labor.filter((q) => q.job_id === x.id), expenses.filter((q) => q.job_id === x.id)))
    .filter((p): p is NonNullable<ReturnType<typeof profit>> => !!p);
  const monthProfit = profits.reduce((s, p) => s + p.amount, 0);
  const monthIds = new Set(monthDone.map((x) => x.id));
  const crewMonth = labor.filter((x) => (x.work_date ? x.work_date.startsWith(month) : monthIds.has(x.job_id))).reduce((t, x) => t + Number(x.hours) * Number(x.rate), 0);
  // Set-aside is a share of real profit, never of revenue.
  const setAside = Math.max(0, monthProfit) * TAX_SET_ASIDE;

  // Revenue by week, last 8 weeks, for the chart.
  const weeks = Array.from({ length: 8 }, (_, i) => {
    const end = addDays(today, -7 * (7 - i));
    const start = addDays(end, -6);
    const total = jobs
      .filter((x) => x.status === "Completed" && x.job_date && x.job_date >= start && x.job_date <= end)
      .reduce((s, x) => s + (x.price ?? 0), 0);
    return { end, total };
  });
  const maxWeek = Math.max(1, ...weeks.map((w) => w.total));

  const monthName = new Date(today + "T12:00:00Z").toLocaleDateString("en-US", { month: "long", timeZone: "UTC" });
  const yearDone = jobs.filter((x) => x.status === "Completed" && x.job_date?.startsWith(today.slice(0, 4)));
  const yearRevenue = yearDone.reduce((s, x) => s + (x.price ?? 0), 0);
  const hour = Number(new Date().toLocaleString("en-US", { hour: "numeric", hourCycle: "h23", timeZone: "America/Chicago" }));
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  // One or two sentences, the way an assistant would open the day.
  const waiting = requests.length + (msgCount ?? 0);
  const first = agenda[0];
  const firstAt = first ? wallParts(first.scheduled_at as string) : null;
  const oldest = [...requests].sort((a, b) => a.created_at.localeCompare(b.created_at))[0];
  const crewNote = crewDone.length === 1
    ? `${crewDone[0].reports.map((r) => r.who).join(" and ")} finished ${crewDone[0].visit ? "the estimate for " : ""}${crewDone[0].job.crm_customers?.name ?? "a job"}. Check it below.`
    : `The crew finished ${crewDone.length} visits and jobs. Check them below.`;
  const brief = [
    crewDone.length > 0 ? crewNote : waiting > 0
      ? waiting === 1 && oldest && oldest.name !== "No name given"
        ? `${oldest.name} is waiting to hear from you.`
        : `${waiting} ${waiting === 1 ? "person is" : "people are"} waiting to hear from you.`
      : toPrice.length > 0
        ? toPrice.length === 1 ? `${byId.get(toPrice[0].customer_id)?.name ?? "Someone"} is waiting on your price.` : `${toPrice.length} people are waiting on your price.`
      : due.length > 0
        ? due.length === 1 ? `${due[0].customer.name} is due for a check-in.` : `${due.length} people are due for a check-in.`
        : unpaid.length > 0
          ? `You're owed ${money(unpaidTotal)}.`
          : "Nobody is waiting on you.",
    first && firstAt
      ? `${firstAt.date === today ? "Today" : "Tomorrow"} starts with ${byId.get(first.customer_id)?.name ?? "a job"} at ${timeLabel(first.scheduled_at as string)}.`
      : needsTime.length > 0
        ? `${byId.get(needsTime[0].customer_id)?.name ?? "A job"} still needs a time.`
        : "Nothing on the calendar through tomorrow.",
  ].join(" ");
  const allClear = requests.length + (msgCount ?? 0) + due.length + unpaid.length + agenda.length + crewDone.length + cantMake.length + toPrice.length + todos.filter((t) => !t.done_at).length === 0;

  return (
    <main className="mx-auto max-w-3xl px-5 py-8">
      <h1>{greeting}, Harrison.</h1>
      <p className="mt-1.5 text-[var(--ink-soft)]">{brief}</p>

      <dl className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-[var(--line)] !bg-[var(--line)]">
        <Figure label={monthName} value={money(monthRevenue)} sub={`${monthDone.length} ${monthDone.length === 1 ? "job" : "jobs"}`} />
        <Figure label={today.slice(0, 4)} value={money(yearRevenue)} sub={`${yearDone.length} jobs`} />
      </dl>

      {/* Lights: red is late or unanswered, amber is waiting, green is clear. */}
      <div className="mt-3 divide-y divide-[var(--line)] overflow-hidden rounded-xl border border-[var(--line)]">
        <Need label="Requests to answer" value={String(requests.length + (msgCount ?? 0))} href="/admin/requests" on={requests.length + (msgCount ?? 0) > 0} light="var(--danger)" />
        {needsTime.length > 0 && <Need label="Said yes, needs a time" value={String(needsTime.length)} href="/admin/schedule#needs" on light="var(--danger)" />}
        {toPrice.length > 0 && <Need label="Needs your price" value={String(toPrice.length)} href="#price" on light="var(--danger)" />}
        <Need label="Check-ins due" value={String(due.length)} href="/admin/clients?view=due" on={due.length > 0} light="var(--amber)" />
        <Need label={unpaid.length ? `Unpaid (${unpaid.length})` : "Unpaid"} value={money(unpaidTotal)} href="#unpaid" on={unpaid.length > 0} light="var(--amber)" />
        <Need label={quotes.length ? `Quotes out (${quotes.length})` : "Quotes out"} value={money(quoteValue)} href="/admin/quotes" on={quotes.length > 0} light="var(--ink-soft)" />
        {crewOwed > 0 && <Need label="Owed to the crew" value={exact(crewOwed)} href="/admin/crew" on light="var(--amber)" />}
      </div>

      {allClear && <p className="mt-8 rounded-xl border border-dashed border-[var(--line-strong)] p-6 text-center text-[var(--muted)]">Nothing needs you.</p>}

      <NotifyCard pushKey={keys?.public_key ?? null} />

      {crewDone.length > 0 && (
        <Block title="Crew finished" sub="Nothing is saved until you check it.">
          <ul className="space-y-3">{crewDone.map((d) => <CrewDone key={d.job.id + d.visit} d={d} />)}</ul>
        </Block>
      )}

      {unpaid.length > 0 && (
        <Block title="Waiting on payment" id="unpaid">
          <ul className="space-y-2">
            {unpaid.map((x) => {
              const cu = byId.get(x.customer_id);
              return cu && (
                <li key={x.id} className="rounded-xl border border-[var(--line)] px-4 py-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <Link href={`/admin/clients/${x.customer_id}`} className="font-medium hover:text-[var(--clay)]">{cu.name}</Link>
                    <span className={MONO + " tnum shrink-0 text-sm"}>{x.price == null ? "No price" : exact(Number(x.price))}</span>
                  </div>
                  <PayText job={x} customer={{ id: cu.id, name: cu.name, phone: cu.phone, no_texts: cu.no_texts }} />
                </li>
              );
            })}
          </ul>
        </Block>
      )}

      {toPrice.length > 0 && (
        <Block title="Needs your price" id="price" sub="They're waiting on a quote from you.">
          <ul className="space-y-2">
            {toPrice.map((x) => (
              <li key={x.id}>
                <Link href={`/admin/clients/${x.customer_id}`} className="block rounded-xl border border-l-4 border-[var(--line)] border-l-[var(--amber)] px-4 py-3">
                  <p className="font-medium">{byId.get(x.customer_id)?.name}</p>
                  <p className="line-clamp-3 whitespace-pre-line text-sm text-[var(--muted)]">{x.quote_notes ?? x.detail ?? x.material}</p>
                </Link>
              </li>
            ))}
          </ul>
        </Block>
      )}

      {cantMake.length > 0 && (
        <Block title="Crew can't make it">
          <ul className="space-y-2">
            {cantMake.map((m) => (
              <li key={m.job.id + m.who}>
                <Link href={`/admin/schedule?d=${wallParts(m.job.scheduled_at!).date}`} className="block rounded-xl border border-[var(--line)] px-4 py-3">
                  <p className="font-medium">{m.said ? `${m.who} said he can't make it` : `${m.who} is busy ${busyTime(m.hit)}${m.hit.note ? ` (${m.hit.note})` : ""}`}</p>
                  <p className="text-sm text-[var(--muted)]">{byId.get(m.job.customer_id)?.name}, {dayLabel(wallParts(m.job.scheduled_at!).date, today)} at {timeLabel(m.job.scheduled_at!)}</p>
                </Link>
              </li>
            ))}
          </ul>
        </Block>
      )}

      <Block title="Today and tomorrow" href="/admin/schedule" cta="Full schedule">
        {agenda.length === 0 ? (
          <Empty>Nothing on the calendar.</Empty>
        ) : (
          <ul className="space-y-2">
            {agenda.map((x) => {
              const cu = byId.get(x.customer_id);
              const d = wallParts(x.scheduled_at as string).date;
              return (
                <li key={x.id} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--line)] px-4 py-3">
                  <div className="min-w-0">
                    <Link href={`/admin/clients/${x.customer_id}`} className="font-medium hover:text-[var(--clay)]">{cu?.name}</Link>
                    <p className="truncate text-sm text-[var(--muted)]">{x.appointment_type === "estimate" ? "Estimate" : "Job"} · {cu?.address ?? "no address"}</p>
                    {isBooked(x) && <CrewStatus team={(onJobs ?? []).filter((o) => o.job_id === x.id).map((o) => ({ first: (o.crm_crew as unknown as { name: string }).name.split(/\s+/)[0], state: crewState(o as unknown as JobCrew, (clockRows ?? []) as ClockRow[]) }))} />}
                  </div>
                  <span className={MONO + " shrink-0 text-sm " + (dayLabel(d, today) === "Today" ? "text-[var(--clay)]" : "")}>{dayLabel(d, today) === "Today" ? "" : "Tmrw "}{timeLabel(x.scheduled_at as string)}</span>
                </li>
              );
            })}
          </ul>
        )}
        {needsTime.length > 0 && (
          <p className="mt-3 text-sm text-[var(--amber)]">
            {needsTime.length} scheduled {needsTime.length === 1 ? "job has" : "jobs have"} no time yet.{" "}
            <Link href="/admin/schedule" className="underline underline-offset-4">Set one</Link>
          </p>
        )}
      </Block>

      {requests.length > 0 && (
        <Block title="New requests" href="/admin/requests" cta="Open requests">
          <ul className="space-y-2">
            {requests.slice(0, 5).map((r) => (
              <li key={r.id}>
                <Link href="/admin/requests" className="flex items-center justify-between gap-3 rounded-xl border border-[var(--line)] px-4 py-3 hover:border-[var(--clay)]">
                  <div className="min-w-0">
                    <p className="font-medium">{r.name}</p>
                    <p className="truncate text-sm text-[var(--muted)]">
                      {[r.material_name, r.site_visit ? "wants an on-site estimate" : null, r.address].filter(Boolean).join(" · ") || "No details"}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    {r.estimated_total ? <p className={MONO + " tnum text-sm"}>{money(r.estimated_total)}</p> : null}
                    <p className="text-xs text-[var(--muted)]">{ago(r.created_at)}</p>
                  </div>
                </Link>
              </li>
            ))}
            {requests.length > 5 && <li className="text-sm text-[var(--muted)]">and {requests.length - 5} more</li>}
          </ul>
        </Block>
      )}

      {due.length > 0 && (
        <Block title="Check-ins due" href="/admin/clients?view=due" cta="See all">
          <ul className="space-y-2">
            {due.slice(0, 5).map((f) => (
              <li key={f.key} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--line)] px-4 py-3">
                <div className="min-w-0">
                  <Link href={`/admin/clients/${f.customer.id}`} className="font-medium hover:text-[var(--clay)]">{f.customer.name}</Link>
                  <p className="truncate text-sm text-[var(--muted)]">{KIND_LABEL[f.kind]}</p>
                </div>
                <span className={MONO + " shrink-0 text-xs " + (f.days < 0 ? "text-[var(--danger)]" : "text-[var(--muted)]")}>{when(f.days)}</span>
              </li>
            ))}
            {due.length > 5 && <li className="text-sm text-[var(--muted)]">and {due.length - 5} more</li>}
          </ul>
        </Block>
      )}

      {quotes.length > 0 && (
        <Block title="Open quotes" id="quotes" href="/admin/quotes" cta={parked > 0 ? `All quotes (${parked} saved or older)` : "All quotes"}>
          <ul className="space-y-2">
            {quotes.slice(0, 5).map((x) => (
              <li key={x.id} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--line)] px-4 py-3">
                <div className="min-w-0">
                  <Link href={`/admin/clients/${x.customer_id}`} className="font-medium hover:text-[var(--clay)]">{byId.get(x.customer_id)?.name}</Link>
                  <p className="truncate text-sm text-[var(--muted)]">{x.material ?? "Quote"} · quoted {quoteAge(x, today)}d ago</p>
                </div>
                <span className={MONO + " tnum shrink-0 text-sm"}>{money(x.price)}</span>
              </li>
            ))}
            {quotes.length > 5 && <li className="text-sm text-[var(--muted)]">and {quotes.length - 5} more</li>}
          </ul>
        </Block>
      )}

      {/* The numbers, last */}
      <Block title="This month">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Revenue" value={money(monthRevenue)} sub={`${monthDone.length} ${monthDone.length === 1 ? "job" : "jobs"} done`} />
          <Stat label="Profit" value={real.length ? money(monthProfit) : "—"} sub={missing ? `Add costs to ${missing} ${missing === 1 ? "job" : "jobs"}` : real.length ? `${real.length} ${real.length === 1 ? "job" : "jobs"}, real costs` : "No jobs yet"} href={missing ? "/admin/money#costs" : undefined} />
          <Stat label="Crew pay" value={money(crewMonth)} href="/admin/money" />
          <Stat label="Tax set-aside" value={real.length && !missing ? money(setAside) : "—"} sub={missing ? "Needs the job costs first" : `${Math.round(TAX_SET_ASIDE * 100)}% of profit`} />
        </div>
        <div className="mt-3 rounded-xl border border-[var(--line)] p-4">
          <p className="text-xs text-[var(--muted)]">Revenue by week</p>
          <svg viewBox="0 0 320 90" className="mt-3 w-full" role="img" aria-label="Revenue for each of the last 8 weeks">
            {weeks.map((w, i) => {
              const h = Math.max(2, (w.total / maxWeek) * 62);
              const last = i === weeks.length - 1;
              return (
                <g key={w.end}>
                  <rect x={i * 40 + 6} y={70 - h} width="28" height={h} rx="4" fill={last ? "var(--clay)" : "var(--line-strong)"} />
                  <text x={i * 40 + 20} y="85" textAnchor="middle" fontSize="8" fill="var(--muted)">{w.end.slice(5).replace("-", "/")}</text>
                  {w.total > 0 && <text x={i * 40 + 20} y={66 - h} textAnchor="middle" fontSize="8" fill="var(--ink-soft)">{money(w.total)}</text>}
                </g>
              );
            })}
          </svg>
        </div>
      </Block>
    </main>
  );
}

function Figure({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="bg-[var(--paper-warm)] px-4 py-3">
      <dt className="text-xs text-[var(--muted)]">{label}</dt>
      <dd className="mt-0.5 text-2xl font-bold">{value}</dd>
      <dd className="text-xs text-[var(--muted)]">{sub}</dd>
    </div>
  );
}

function Need({ label, value, href, on, light }: { label: string; value: string; href: string; on: boolean; light: string }) {
  return (
    <Link href={href} className="flex min-h-12 items-center gap-3 px-4 py-2.5 hover:bg-[var(--paper-deep)]">
      <i className="h-2 w-2 shrink-0 rounded-full" style={{ background: on ? light : "var(--success)" }} />
      <span className={"flex-1 " + (on ? "" : "text-[var(--muted)]")}>{label}</span>
      <span className={on ? "font-bold" : "text-[var(--muted)]"}>{value}</span>
    </Link>
  );
}

function Stat({ label, value, sub, href }: { label: string; value: string; sub?: string; href?: string }) {
  const inner = (
    <div className="h-full rounded-xl border border-[var(--line)] p-4">
      <p className="text-xs text-[var(--muted)]">{label}</p>
      <p className={"tnum mt-1 text-xl font-extrabold " + MONO}>{value}</p>
      {sub && <p className="mt-0.5 text-xs text-[var(--muted)]">{sub}</p>}
    </div>
  );
  return href ? <Link href={href}>{inner}</Link> : inner;
}

function Block({ title, sub, href, cta, id, children }: { title: string; sub?: string; href?: string; cta?: string; id?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="mt-9 scroll-mt-20">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <div>
          <h2 className={DISPLAY + " text-lg font-extrabold"}>{title}</h2>
          {sub && <p className="text-xs text-[var(--muted)]">{sub}</p>}
        </div>
        {href && <Link href={href} className="shrink-0 text-sm text-[var(--clay)]">{cta}</Link>}
      </div>
      {children}
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border border-dashed border-[var(--line-strong)] p-5 text-center text-[var(--muted)]">{children}</p>;
}
