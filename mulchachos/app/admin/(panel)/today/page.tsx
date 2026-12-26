import Link from "next/link";
import { supabaseServer } from "@/lib/supabase-server";
import { markPaid } from "../../tracker-actions";
import {
  addDays,
  buildFollowUps,
  dayLabel,
  isActiveQuote,
  isLaterQuote,
  isOlderQuote,
  quoteAge,
  KIND_LABEL,
  money,
  ASSUMED_MARGIN,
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

interface Req { id: string; name: string; address: string | null; material_name: string | null; estimated_total: number | null; created_at: string; site_visit: boolean | null }

function ago(iso: string) {
  const mins = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  const d = Math.round(hrs / 24);
  return `${d} ${d === 1 ? "day" : "days"} ago`;
}

export default async function TodayPage() {
  const sb = await supabaseServer();
  const [{ data: c }, { data: j }, { data: req }, { data: lab }, { data: exp }, { count: msgCount }] = await Promise.all([
    sb.from("crm_customers").select("*"),
    sb.from("crm_jobs").select("*"),
    sb.from("estimate_requests").select("id,name,address,material_name,estimated_total,created_at,site_visit").eq("status", "new").order("created_at", { ascending: false }),
    sb.from("crm_labor").select("*"),
    sb.from("crm_expenses").select("*"),
    sb.from("inquiries").select("id", { count: "exact", head: true }).eq("handled", false),
  ]);
  const customers = (c ?? []) as Customer[];
  const jobs = (j ?? []) as Job[];
  const labor = (lab ?? []) as Labor[];
  const expenses = (exp ?? []) as Expense[];
  const requests = (req ?? []) as Req[];
  const byId = new Map(customers.map((x) => [x.id, x]));
  const today = todayDallas();
  const tomorrow = addDays(today, 1);

  const agenda = jobs
    .filter((x) => x.scheduled_at && x.status !== "Cancelled" && [today, tomorrow].includes(wallParts(x.scheduled_at).date))
    .sort((a, b) => (a.scheduled_at as string).localeCompare(b.scheduled_at as string));
  const due = buildFollowUps(customers, jobs, today).filter((f) => f.days <= 0).sort((a, b) => a.days - b.days);
  const unpaid = jobs.filter((x) => x.status === "Completed" && !x.paid);
  const unpaidTotal = unpaid.reduce((s, x) => s + (x.price ?? 0), 0);
  const quotes = jobs.filter((x) => isActiveQuote(x, today)).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const parked = jobs.filter(isLaterQuote).length + jobs.filter((x) => isOlderQuote(x, today)).length;
  const quoteValue = quotes.reduce((s, x) => s + (x.price ?? 0), 0);
  const needsTime = jobs.filter((x) => !x.scheduled_at && x.status === "Scheduled");

  // This month, Dallas time.
  const month = today.slice(0, 7);
  const monthDone = jobs.filter((x) => x.status === "Completed" && x.job_date?.startsWith(month));
  const monthRevenue = monthDone.reduce((s, x) => s + (x.price ?? 0), 0);
  const profits = monthDone
    .map((x) => profit(x, labor.filter((q) => q.job_id === x.id), expenses.filter((q) => q.job_id === x.id)))
    .filter((p): p is NonNullable<ReturnType<typeof profit>> => !!p);
  const monthProfit = profits.reduce((s, p) => s + p.amount, 0);
  const monthIds = new Set(monthDone.map((x) => x.id));
  const crewMonth = labor.filter((x) => monthIds.has(x.job_id)).reduce((t, x) => t + Number(x.hours) * Number(x.rate), 0);
  // Set-aside is a share of profit, never of revenue. Jobs with no costs entered use an assumed margin.
  const guessed = monthDone.filter((x) => !profit(x, labor.filter((q) => q.job_id === x.id), expenses.filter((q) => q.job_id === x.id)));
  const estProfit = monthProfit + guessed.reduce((s, x) => s + (x.price ?? 0) * ASSUMED_MARGIN, 0);
  const setAside = Math.max(0, estProfit) * TAX_SET_ASIDE;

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

  const hour = Number(new Date().toLocaleString("en-US", { hour: "numeric", hour12: false, timeZone: "America/Chicago" }));
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const allClear = requests.length + (msgCount ?? 0) + due.length + unpaid.length + agenda.length === 0;

  return (
    <main className="mx-auto max-w-3xl px-5 py-8">
      <p className={MONO + " text-xs uppercase tracking-widest text-[var(--muted)]"}>
        {new Date(today + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" })}
      </p>
      <h1 className={DISPLAY + " mt-1 text-3xl font-extrabold tracking-tight"}>{greeting}, Harrison</h1>

      {/* What needs you, most pressing first */}
      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tile label="New requests" value={String(requests.length + (msgCount ?? 0))} sub={(msgCount ?? 0) > 0 ? `incl. ${msgCount} ${msgCount === 1 ? "message" : "messages"}` : "waiting on you"} color="var(--clay)" href="/admin/requests" hot={requests.length + (msgCount ?? 0) > 0} />
        <Tile label="Reach out" value={String(due.length)} sub="due or overdue" color="var(--violet)" href="/admin/followups" hot={due.length > 0} />
        <Tile label="Unpaid" value={money(unpaidTotal)} sub={`${unpaid.length} ${unpaid.length === 1 ? "job" : "jobs"}`} color="var(--amber)" href="#unpaid" hot={unpaid.length > 0} />
        <Tile label="Open quotes" value={money(quoteValue)} sub={`${quotes.length} in the last 2 weeks`} color="var(--success)" href="#quotes" />
      </div>

      {allClear && <p className="mt-8 rounded-xl border border-dashed border-[var(--line-strong)] p-6 text-center text-[var(--muted)]">All clear. Nothing needs you right now.</p>}

      {requests.length > 0 && (
        <Block title="New requests" sub="Newest first." href="/admin/requests" cta="Open requests">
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

      {due.length > 0 && (
        <Block title="Reach out" sub="Most overdue first." href="/admin/followups" cta="All follow-ups">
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

      {unpaid.length > 0 && (
        <Block title="Waiting on payment" id="unpaid">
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
                  <button className="rounded-lg bg-[var(--success)] px-3 py-2 text-sm font-semibold text-[#0b1a14]">Paid</button>
                </form>
              </li>
            ))}
          </ul>
        </Block>
      )}

      {quotes.length > 0 && (
        <Block title="Open quotes" sub="Sent in the last 2 weeks, newest first." id="quotes" href="/admin/quotes" cta={parked > 0 ? `All quotes (${parked} saved or older)` : "All quotes"}>
          <ul className="space-y-2">
            {quotes.slice(0, 5).map((x) => (
              <li key={x.id} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--line)] px-4 py-3">
                <div className="min-w-0">
                  <Link href={`/admin/clients/${x.customer_id}`} className="font-medium hover:text-[var(--clay)]">{byId.get(x.customer_id)?.name}</Link>
                  <p className="truncate text-sm text-[var(--muted)]">{x.material ?? "Quote"} · sent {quoteAge(x, today)}d ago</p>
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
          <Stat label="Profit" value={profits.length ? money(monthProfit) : "—"} sub={profits.length ? `on ${profits.length} costed` : "add job costs"} />
          <Stat label="Crew pay" value={money(crewMonth)} href="/admin/money" />
          <Stat label="Tax set-aside" value={money(setAside)} sub={`${Math.round(TAX_SET_ASIDE * 100)}% of profit${guessed.length ? `, ${Math.round(ASSUMED_MARGIN * 100)}% margin assumed on ${guessed.length}` : ""}`} />
        </div>
        <div className="mt-3 rounded-xl border border-[var(--line)] p-4">
          <p className="text-[10px] uppercase tracking-wider text-[var(--muted)]">Revenue by week</p>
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

function Tile({ label, value, sub, color, href, hot }: { label: string; value: string; sub: string; color: string; href: string; hot?: boolean }) {
  return (
    <Link href={href} className="block rounded-xl border border-[var(--line)] bg-[var(--paper-warm)] p-4 transition-colors hover:border-[var(--line-strong)]" style={{ borderTop: `3px solid ${hot ? color : "var(--line)"}` }}>
      <p className="text-[10px] uppercase tracking-wider text-[var(--muted)]">{label}</p>
      <p className={"tnum mt-1 text-2xl font-extrabold " + MONO} style={hot ? { color } : undefined}>{value}</p>
      <p className="mt-0.5 text-xs text-[var(--muted)]">{sub}</p>
    </Link>
  );
}

function Stat({ label, value, sub, href }: { label: string; value: string; sub?: string; href?: string }) {
  const inner = (
    <div className="h-full rounded-xl border border-[var(--line)] p-4">
      <p className="text-[10px] uppercase tracking-wider text-[var(--muted)]">{label}</p>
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
