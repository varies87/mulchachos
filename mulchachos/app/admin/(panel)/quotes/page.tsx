import Link from "next/link";
import QuoteLog, { type QuoteLogRow } from "@/components/admin/QuoteLog";
import { getCustomers, getJobs, getSb } from "@/lib/admin-data";
import { markQuoteLost, reviveQuote, snoozeQuote } from "../../tracker-actions";
import {
  isActiveQuote,
  isLaterQuote,
  isLead,
  isOlderQuote,
  money,
  quoteAge,
  todayDallas,
  type Customer,
  type Job,
} from "@/lib/tracker";

export const dynamic = "force-dynamic";

const MONO = "font-[family-name:var(--font-mono)]";
const DISPLAY = "font-[family-name:var(--font-display)]";
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** The first of each of the next nine months, as choices for "remind me". */
function reminderChoices(today: string) {
  const [y, m] = today.split("-").map(Number);
  return Array.from({ length: 9 }, (_, i) => {
    const idx = m - 1 + i + 1;
    const year = y + Math.floor(idx / 12);
    const month = idx % 12;
    return { value: `${year}-${String(month + 1).padStart(2, "0")}-01`, label: `${MONTHS[month]}${year !== y ? " " + year : ""}` };
  });
}

const prettyDate = (d: string) =>
  new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

export default async function QuotesPage() {
  const sb = await getSb();
  const [list, jobs, { data: ql }] = await Promise.all([
    getCustomers(),
    getJobs(),
    sb.from("crm_quotes").select("*").order("created_at", { ascending: false }).limit(200),
  ]);
  const customers = new Map(list.map((x) => [x.id, x]));
  const logRows: QuoteLogRow[] = (ql ?? []).map((r) => ({
      id: r.id as string,
      customerId: r.customer_id as string,
      name: customers.get(r.customer_id as string)?.name ?? "Unknown",
      total: Number(r.total),
      via: r.via as "email" | "saved" | "text",
      sentTo: (r.sent_to as string | null) ?? null,
      createdAt: r.created_at as string,
      url: `/quote/${r.key}`,
    acceptedAt: (r.accepted_at as string | null) ?? null,
  }));
  const today = todayDallas();
  const choices = reminderChoices(today);

  // The newest page made for each job says whether its quote actually went out.
  const made = new Map<string, string>();
  for (const r of (ql ?? [])) if (r.job_id && !made.has(r.job_id)) made.set(r.job_id, r.via);
  const leads = jobs.filter((x) => isLead(x) && !(x.remind_on && x.remind_on > today)).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const isUp = new Set(leads.map((x) => x.id));
  const unsent = jobs.filter((x) => !isUp.has(x.id) && x.status === "Quoted" && !x.visit_for && (x.price ?? 0) > 0 && made.get(x.id) === "saved" && !(x.remind_on && x.remind_on > today));
  for (const x of unsent) isUp.add(x.id);
  const active = jobs.filter((x) => isActiveQuote(x, today) && !isUp.has(x.id)).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const later = jobs.filter((x) => isLaterQuote(x) && !isUp.has(x.id)).sort((a, b) => (a.remind_on as string).localeCompare(b.remind_on as string));
  const older = jobs.filter((x) => isOlderQuote(x, today) && !isUp.has(x.id)).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const sum = (l: Job[]) => l.reduce((t, x) => t + (x.price ?? 0), 0);

  return (
    <main className="mx-auto max-w-3xl px-5 py-8">
      <h1 className={DISPLAY + " text-3xl font-extrabold tracking-tight"}>Quotes</h1>
      <p className="mt-1 text-sm text-[var(--muted)]">
        Leads don’t have a price yet. Quotes do. Waiting on them means priced in the last two weeks. Save the rest for later, like spring mulch, and they come back on the date you pick.
      </p>

      {leads.length > 0 && (
        <Section title="Leads, need a price" sub={`${leads.length} ${leads.length === 1 ? "person" : "people"}. Longest wait first.`}>
          {leads.map((x) => <Card key={x.id} job={x} cu={customers.get(x.customer_id)} choices={choices} today={today} kind="lead" />)}
        </Section>
      )}
      {unsent.length > 0 && (
        <Section title="Made, not sent" sub={`${unsent.length} · ${money(sum(unsent))}`}>
          {unsent.map((x) => <Card key={x.id} job={x} cu={customers.get(x.customer_id)} choices={choices} today={today} kind="unsent" />)}
        </Section>
      )}

      <Section title="Waiting on them" sub={`Last 2 weeks · ${active.length} · ${money(sum(active))}`}>
        {active.length === 0 ? <Empty>No open quotes from the last two weeks.</Empty> : active.map((x) => <Card key={x.id} job={x} cu={customers.get(x.customer_id)} choices={choices} today={today} />)}
      </Section>

      <Section title="Saved for later" sub={`${later.length} · ${money(sum(later))}`}>
        {later.length === 0 ? (
          <Empty>Nothing saved. Use “Remind me” on a quote that wants to wait.</Empty>
        ) : (
          later.map((x) => <Card key={x.id} job={x} cu={customers.get(x.customer_id)} choices={choices} today={today} saved />)
        )}
      </Section>

      {older.length > 0 && (
        <details className="mt-10">
          <summary className={DISPLAY + " cursor-pointer text-lg font-extrabold"}>
            Older, no answer <span className="text-sm font-normal text-[var(--muted)]">· {older.length} · {money(sum(older))}</span>
          </summary>
          <p className="mt-1 text-sm text-[var(--muted)]">Over two weeks with no reply. Save the ones that might come back, and mark the rest lost.</p>
          <div className="mt-3 space-y-3">
            {older.map((x) => <Card key={x.id} job={x} cu={customers.get(x.customer_id)} choices={choices} today={today} />)}
          </div>
        </details>
      )}
      <QuoteLog rows={logRows.slice(0, 30)} showName />
    </main>
  );
}

function Section({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <section className="mt-9">
      <div className="mb-3">
        <h2 className={DISPLAY + " text-lg font-extrabold"}>{title}</h2>
        <p className="text-xs text-[var(--muted)]">{sub}</p>
      </div>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border border-dashed border-[var(--line-strong)] p-5 text-center text-[var(--muted)]">{children}</p>;
}

function Card({ job, cu, choices, today, saved, kind }: { job: Job; cu?: Customer; choices: { value: string; label: string }[]; today: string; saved?: boolean; kind?: "lead" | "unsent" }) {
  const age = quoteAge(job, today);
  return (
    <article className="rounded-xl border border-[var(--line)] p-4">
      <div className="flex items-baseline justify-between gap-3">
        <Link href={`/admin/clients/${job.customer_id}`} className="font-semibold hover:text-[var(--clay)]">{cu?.name ?? "Unknown"}</Link>
        <span className={MONO + " tnum font-semibold"}>{money(job.price)}</span>
      </div>
      <p className="mt-1 line-clamp-2 text-sm text-[var(--ink-soft)]">{[job.material, job.detail].filter(Boolean).join(": ")}</p>
      <p className="mt-1 text-xs text-[var(--muted)]">
        {saved ? <span className="text-[var(--amber)]">Remind {prettyDate(job.remind_on as string)}</span> : kind === "lead" ? `Asked ${age} ${age === 1 ? "day" : "days"} ago` : kind === "unsent" ? "They haven't seen this yet" : `Quoted ${age} ${age === 1 ? "day" : "days"} ago`}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        {kind && <Link href={`/admin/clients/${job.customer_id}`} className="rounded-lg bg-[var(--clay)] px-3 py-2 font-medium text-[var(--on-clay)]">{kind === "lead" ? "Price it" : "Open it"}</Link>}
        {cu?.phone && <a href={`tel:${cu.phone}`} className="rounded-lg border border-[var(--line-strong)] px-3 py-2">Call</a>}
        {cu?.phone && <a href={`sms:${cu.phone}`} className="rounded-lg border border-[var(--line-strong)] px-3 py-2">Text</a>}
        {saved && (
          <form action={reviveQuote}>
            <input type="hidden" name="job_id" value={job.id} />
            <input type="hidden" name="customer_id" value={job.customer_id} />
            <button className="rounded-lg border border-[var(--clay)] px-3 py-2 text-[var(--clay)]">Bring back now</button>
          </form>
        )}
        <form action={markQuoteLost}>
          <input type="hidden" name="job_id" value={job.id} />
          <input type="hidden" name="customer_id" value={job.customer_id} />
          <button className="rounded-lg px-3 py-2 text-[var(--muted)]">Lost</button>
        </form>
      </div>
      <form action={snoozeQuote} className="mt-3 flex items-center gap-2">
        <input type="hidden" name="job_id" value={job.id} />
        <input type="hidden" name="customer_id" value={job.customer_id} />
        <select name="remind_on" defaultValue={saved ? job.remind_on ?? "" : ""} required className="min-w-0 flex-1 rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3 py-2.5 text-sm">
          <option value="" disabled>{saved ? "Change reminder" : "Remind me in…"}</option>
          {choices.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <button className="shrink-0 rounded-lg bg-[var(--clay)] px-4 py-2.5 text-sm font-medium text-white">{saved ? "Update" : "Save for later"}</button>
      </form>
    </article>
  );
}
