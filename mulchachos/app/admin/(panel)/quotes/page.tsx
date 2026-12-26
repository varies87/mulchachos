import Link from "next/link";
import QuoteLog, { type QuoteLogRow } from "@/components/admin/QuoteLog";
import { signedQuoteUrl } from "@/lib/quote-store";
import { supabaseServer } from "@/lib/supabase-server";
import { markQuoteLost, reviveQuote, snoozeQuote } from "../../tracker-actions";
import {
  isActiveQuote,
  isLaterQuote,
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
  const sb = await supabaseServer();
  const [{ data: c }, { data: j }] = await Promise.all([sb.from("crm_customers").select("*"), sb.from("crm_jobs").select("*")]);
  const customers = new Map(((c ?? []) as Customer[]).map((x) => [x.id, x]));
  const jobs = (j ?? []) as Job[];
  const { data: ql } = await sb.from("crm_quotes").select("*").order("created_at", { ascending: false }).limit(30);
  const logRows: QuoteLogRow[] = await Promise.all(
    (ql ?? []).map(async (r) => ({
      id: r.id as string,
      customerId: r.customer_id as string,
      name: customers.get(r.customer_id as string)?.name ?? "Unknown",
      total: Number(r.total),
      via: r.via as "email" | "saved" | "text",
      sentTo: (r.sent_to as string | null) ?? null,
      createdAt: r.created_at as string,
      url: await signedQuoteUrl(sb, r.pdf_path as string | null, 3600),
    })),
  );
  const today = todayDallas();
  const choices = reminderChoices(today);

  const active = jobs.filter((x) => isActiveQuote(x, today)).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const later = jobs.filter(isLaterQuote).sort((a, b) => (a.remind_on as string).localeCompare(b.remind_on as string));
  const older = jobs.filter((x) => isOlderQuote(x, today)).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const sum = (l: Job[]) => l.reduce((t, x) => t + (x.price ?? 0), 0);

  return (
    <main className="mx-auto max-w-3xl px-5 py-8">
      <h1 className={DISPLAY + " text-3xl font-extrabold tracking-tight"}>Quotes</h1>
      <p className="mt-1 text-sm text-[var(--muted)]">
        Open means sent in the last two weeks. Save the rest for later, like spring mulch, and they come back on the date you pick.
      </p>

      <Section title="Open" sub={`Last 2 weeks · ${active.length} · ${money(sum(active))}`}>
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
      <QuoteLog rows={logRows} showName />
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

function Card({ job, cu, choices, today, saved }: { job: Job; cu?: Customer; choices: { value: string; label: string }[]; today: string; saved?: boolean }) {
  const age = quoteAge(job, today);
  return (
    <article className="rounded-xl border border-[var(--line)] p-4">
      <div className="flex items-baseline justify-between gap-3">
        <Link href={`/admin/clients/${job.customer_id}`} className="font-semibold hover:text-[var(--clay)]">{cu?.name ?? "Unknown"}</Link>
        <span className={MONO + " tnum font-semibold"}>{money(job.price)}</span>
      </div>
      <p className="mt-1 line-clamp-2 text-sm text-[var(--ink-soft)]">{[job.material, job.detail].filter(Boolean).join(": ")}</p>
      <p className="mt-1 text-xs text-[var(--muted)]">
        {saved ? <span className="text-[var(--amber)]">Remind {prettyDate(job.remind_on as string)}</span> : `Sent ${age} ${age === 1 ? "day" : "days"} ago`}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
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
