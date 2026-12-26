import Link from "next/link";
import { supabaseServer } from "@/lib/supabase-server";
import { markPaid } from "../../tracker-actions";
import {
  addDays,
  buildFollowUps,
  dayLabel,
  KIND_LABEL,
  money,
  profit,
  TAX_SET_ASIDE,
  timeLabel,
  todayDallas,
  wallParts,
  when,
  type Customer,
  type Expense,
  type Job,
  type Labor,
} from "@/lib/tracker";

export const dynamic = "force-dynamic";

const MONO = "font-[family-name:var(--font-mono)]";
const DISPLAY = "font-[family-name:var(--font-display)]";

export default async function TodayPage() {
  const sb = await supabaseServer();
  const [{ data: c }, { data: j }, { data: req }, { data: lab }, { data: exp }] = await Promise.all([
    sb.from("crm_customers").select("*"),
    sb.from("crm_jobs").select("*"),
    sb.from("estimate_requests").select("id,status").eq("status", "new"),
    sb.from("crm_labor").select("*"),
    sb.from("crm_expenses").select("*"),
  ]);
  const labor = (lab ?? []) as Labor[];
  const expenses = (exp ?? []) as Expense[];
  const customers = (c ?? []) as Customer[];
  const jobs = (j ?? []) as Job[];
  const byId = new Map(customers.map((x) => [x.id, x]));
  const today = todayDallas();
  const tomorrow = addDays(today, 1);

  const agenda = jobs
    .filter((x) => x.scheduled_at && x.status !== "Cancelled" && [today, tomorrow].includes(wallParts(x.scheduled_at).date))
    .sort((a, b) => (a.scheduled_at as string).localeCompare(b.scheduled_at as string));

  const due = buildFollowUps(customers, jobs, today).filter((f) => f.days <= 0);
  const unpaid = jobs.filter((x) => x.status === "Completed" && !x.paid);
  const unpaidTotal = unpaid.reduce((s, x) => s + (x.price ?? 0), 0);
  const needsTime = jobs.filter((x) => !x.scheduled_at && (x.status === "Quoted" || x.status === "Scheduled") && x.price);
  const quotes = jobs.filter((x) => x.status === "Quoted" && (x.price ?? 0) > 0);
  const quoteValue = quotes.reduce((s, x) => s + (x.price ?? 0), 0);

  // This month, Dallas time.
  const month = today.slice(0, 7);
  const monthDone = jobs.filter((x) => x.status === "Completed" && x.job_date?.startsWith(month));
  const monthRevenue = monthDone.reduce((s, x) => s + (x.price ?? 0), 0);
  const profits = monthDone.map((x) => profit(x, labor.filter((q) => q.job_id === x.id), expenses.filter((q) => q.job_id === x.id))).filter((p): p is NonNullable<ReturnType<typeof profit>> => !!p);
  const monthProfit = profits.reduce((s, p) => s + p.amount, 0);

  const monthJobIds = new Set(monthDone.map((x) => x.id));
  const crewMonth = labor.filter((x) => monthJobIds.has(x.job_id)).reduce((t, x) => t + Number(x.hours) * Number(x.rate), 0);
  const setAside = Math.max(0, profits.length ? monthProfit : monthRevenue) * TAX_SET_ASIDE;

  const hour = Number(new Date().toLocaleString("en-US", { hour: "numeric", hour12: false, timeZone: "America/Chicago" }));
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const newRequests = (req ?? []).length;

  return (
    <main className="mx-auto max-w-2xl px-5 py-8">
      <p className={MONO + " text-xs uppercase tracking-widest text-[var(--muted)]"}>
        {new Date(today + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" })}
      </p>
      <h1 className={DISPLAY + " mt-1 text-3xl font-extrabold tracking-tight"}>{greeting}, Harrison</h1>

      <div className="mt-6 grid grid-cols-2 gap-3">
        <Tile label="This month" value={money(monthRevenue)} sub={profits.length ? `${money(monthProfit)} profit` : `${monthDone.length} jobs done`} accent />
        <Tile label="Open quotes" value={money(quoteValue)} sub={`${quotes.length} waiting`} />
        <Tile label="Unpaid" value={money(unpaidTotal)} sub={`${unpaid.length} ${unpaid.length === 1 ? "job" : "jobs"}`} hot={unpaid.length > 0} />
        <Tile label="Crew pay" value={money(crewMonth)} sub="this month" href="/admin/money" />
        <Tile label="Tax set-aside" value={money(setAside)} sub={`${Math.round(TAX_SET_ASIDE * 100)}% of ${profits.length ? "profit" : "revenue"}, estimate`} />
        <Tile label="New requests" value={String(newRequests)} sub="not yet handled" href="/admin/requests" />
      </div>

      <Block title="On the calendar" href="/admin/schedule" cta="Full schedule">
        {agenda.length === 0 ? (
          <Empty>Nothing today or tomorrow.</Empty>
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
                  </div>
                  <span className={MONO + " shrink-0 text-sm"}>{dayLabel(d, today) === "Today" ? "" : "Tmrw "}{timeLabel(x.scheduled_at as string)}</span>
                </li>
              );
            })}
          </ul>
        )}
        {needsTime.length > 0 && (
          <p className="mt-3 text-sm text-[var(--muted)]">
            {needsTime.length} quoted {needsTime.length === 1 ? "job has" : "jobs have"} no time yet.{" "}
            <Link href="/admin/schedule" className="text-[var(--clay)] underline underline-offset-4">Schedule</Link>
          </p>
        )}
      </Block>

      <Block title="Reach out today" href="/admin/followups" cta="All follow-ups">
        {due.length === 0 ? (
          <Empty>Nobody is due. Nice work.</Empty>
        ) : (
          <ul className="space-y-2">
            {due.slice(0, 5).map((f) => (
              <li key={f.key} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--line)] px-4 py-3">
                <div className="min-w-0">
                  <Link href={`/admin/clients/${f.customer.id}`} className="font-medium hover:text-[var(--clay)]">{f.customer.name}</Link>
                  <p className="truncate text-sm text-[var(--muted)]">{KIND_LABEL[f.kind]}</p>
                </div>
                <span className={MONO + " shrink-0 text-xs " + (f.days < 0 ? "text-[var(--clay)]" : "text-[var(--muted)]")}>{when(f.days)}</span>
              </li>
            ))}
            {due.length > 5 && <li className="text-sm text-[var(--muted)]">and {due.length - 5} more</li>}
          </ul>
        )}
      </Block>

      {unpaid.length > 0 && (
        <Block title="Waiting on payment">
          <ul className="space-y-2">
            {unpaid.map((x) => (
              <li key={x.id} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--line)] px-4 py-3">
                <div className="min-w-0">
                  <Link href={`/admin/clients/${x.customer_id}`} className="font-medium hover:text-[var(--clay)]">{byId.get(x.customer_id)?.name}</Link>
                  <p className={MONO + " text-sm text-[var(--muted)]"}>{money(x.price)}</p>
                </div>
                <form action={markPaid} className="flex shrink-0 items-center gap-2">
                  <input type="hidden" name="job_id" value={x.id} />
                  <input type="hidden" name="customer_id" value={x.customer_id} />
                  <select name="payment_method" defaultValue="" className="rounded-lg border border-[var(--line)] bg-[var(--paper)] px-2 py-2 text-sm">
                    <option value="">How?</option>
                    {["Venmo", "Zelle", "Check", "Cash", "Card", "Other"].map((m) => <option key={m}>{m}</option>)}
                  </select>
                  <button className="rounded-lg border border-[var(--ink)] px-3 py-2 text-sm font-medium">Paid</button>
                </form>
              </li>
            ))}
          </ul>
        </Block>
      )}
    </main>
  );
}

function Tile({ label, value, sub, accent, hot, href }: { label: string; value: string; sub?: string; accent?: boolean; hot?: boolean; href?: string }) {
  const inner = (
    <div className="h-full rounded-xl border border-[var(--line)] bg-[var(--paper-warm)] p-4">
      <p className="text-[10px] uppercase tracking-wider text-[var(--muted)]">{label}</p>
      <p className={"tnum mt-1 text-2xl font-extrabold " + MONO + (accent || hot ? " text-[var(--clay)]" : "")}>{value}</p>
      {sub && <p className="mt-0.5 text-xs text-[var(--muted)]">{sub}</p>}
    </div>
  );
  return href ? <Link href={href}>{inner}</Link> : inner;
}

function Block({ title, href, cta, children }: { title: string; href?: string; cta?: string; children: React.ReactNode }) {
  return (
    <section className="mt-9">
      <div className="mb-3 flex items-baseline justify-between">
        <h2 className={DISPLAY + " text-lg font-extrabold"}>{title}</h2>
        {href && <Link href={href} className="text-sm text-[var(--clay)]">{cta}</Link>}
      </div>
      {children}
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border border-dashed border-[var(--line-strong)] p-5 text-center text-[var(--muted)]">{children}</p>;
}
