import Link from "next/link";
import { supabaseServer } from "@/lib/supabase-server";
import { completeFollowUp } from "../../tracker-actions";
import {
  buildFollowUps,
  draftMessage,
  firstName,
  KIND_LABEL,
  money,
  smsHref,
  todayDallas,
  when,
  type Customer,
  type FollowUp,
  type Job,
} from "@/lib/tracker";

export const dynamic = "force-dynamic";

const MONO = "font-[family-name:var(--font-mono)]";
const DISPLAY = "font-[family-name:var(--font-display)]";

export default async function FollowUpsPage() {
  const sb = await supabaseServer();
  const [{ data: c }, { data: j }] = await Promise.all([
    sb.from("crm_customers").select("*"),
    sb.from("crm_jobs").select("*"),
  ]);
  const customers = (c ?? []) as Customer[];
  const jobs = (j ?? []) as Job[];

  const today = todayDallas();
  const all = buildFollowUps(customers, jobs, today);
  const now = all.filter((f) => f.days <= 7);
  const soon = all.filter((f) => f.days > 7 && f.days <= 60);
  const later = all.filter((f) => f.days > 60);

  // Quotes still waiting on an answer, worth a nudge.
  const open = jobs.filter((x) => x.status === "Quoted" && (x.price ?? 0) > 0);
  const openValue = open.reduce((s, x) => s + (x.price ?? 0), 0);
  const unpaid = jobs.filter((x) => x.status === "Completed" && !x.paid);

  const dateLabel = new Date(today + "T12:00:00Z").toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });

  return (
    <main className="mx-auto max-w-2xl px-5 py-8">
      <p className={MONO + " text-xs uppercase tracking-widest text-[var(--muted)]"}>{dateLabel}</p>
      <h1 className={DISPLAY + " mt-1 text-3xl font-extrabold tracking-tight"}>Who to reach out to</h1>
      <p className="mt-2 text-[var(--ink-soft)]">
        {now.length === 0
          ? "You're caught up. Nobody is due this week."
          : `${now.length} ${now.length === 1 ? "person is" : "people are"} due now or within a week.`}
      </p>

      <div className="mt-6 grid grid-cols-3 gap-3">
        <Tile label="Due now" value={String(now.length)} hot={now.some((f) => f.days < 0)} />
        <Tile label="Open quotes" value={`${open.length}`} sub={money(openValue)} />
        <Tile label="Unpaid" value={String(unpaid.length)} sub={money(unpaid.reduce((s, x) => s + (x.price ?? 0), 0))} />
      </div>

      <Section title="Due now" items={now} empty="Nothing due. Nice work." />
      {soon.length > 0 && <Section title="Coming up" items={soon} compact />}
      {later.length > 0 && <Section title="Later this year and beyond" items={later} compact />}

      <p className="mt-10 text-center text-sm text-[var(--muted)]">
        Every customer gets a 48-hour check-in with a review ask, a 6-month check-in after each job, and an
        annual check-in every year after that, whether they bought again or not.{" "}
        <Link href="/admin/clients" className="text-[var(--clay)] underline underline-offset-4">
          See all clients
        </Link>
      </p>
    </main>
  );
}

function Tile({ label, value, sub, hot }: { label: string; value: string; sub?: string; hot?: boolean }) {
  return (
    <div className="rounded-xl border border-[var(--line)] bg-[var(--paper-warm)] p-3">
      <p className="text-[10px] uppercase tracking-wider text-[var(--muted)]">{label}</p>
      <p className={"tnum mt-1 text-2xl font-extrabold " + MONO + (hot ? " text-[var(--clay)]" : "")}>{value}</p>
      {sub && <p className={MONO + " text-xs text-[var(--muted)]"}>{sub}</p>}
    </div>
  );
}

function Section({ title, items, empty, compact }: { title: string; items: FollowUp[]; empty?: string; compact?: boolean }) {
  return (
    <section className="mt-9">
      <h2 className={DISPLAY + " text-lg font-extrabold"}>{title}</h2>
      {items.length === 0 ? (
        <p className="mt-3 rounded-xl border border-dashed border-[var(--line-strong)] p-6 text-center text-[var(--muted)]">
          {empty}
        </p>
      ) : (
        <ul className="mt-3 space-y-3">
          {items.map((f) => (compact ? <Row key={f.key} f={f} /> : <Card key={f.key} f={f} />))}
        </ul>
      )}
    </section>
  );
}

function Card({ f }: { f: FollowUp }) {
  const msg = draftMessage(f);
  const href = smsHref(f.customer.phone, msg);
  const overdue = f.days < 0;
  const did = [f.job?.material, f.job?.detail].filter(Boolean).join(": ");
  return (
    <li
      className={
        "rounded-xl border bg-[var(--paper)] p-4 shadow-[0_1px_0_var(--line)] " +
        (overdue ? "border-l-4 border-[var(--line)] border-l-[var(--clay)]" : "border-[var(--line)] border-l-4 border-l-[var(--rose)]")
      }
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <Link href={`/admin/clients/${f.customer.id}`} className="text-lg font-semibold hover:text-[var(--clay)]">
            {f.customer.name}
          </Link>
          <p className="text-sm text-[var(--ink-soft)]">{KIND_LABEL[f.kind]}</p>
        </div>
        <span
          className={
            "shrink-0 rounded-full px-2.5 py-1 text-xs " +
            (overdue ? "bg-[var(--clay)] text-white" : "bg-[var(--paper-deep)] text-[var(--clay-deep)]")
          }
        >
          {when(f.days)}
        </span>
      </div>

      {did && <p className="mt-2 line-clamp-2 text-sm text-[var(--muted)]">{did}</p>}
      {f.customer.future_projects && (
        <p className="mt-1 text-sm text-[var(--ink-soft)]">
          <span className="text-[var(--muted)]">Mentioned:</span> {f.customer.future_projects}
        </p>
      )}

      <p className="mt-3 rounded-lg bg-[var(--paper-warm)] p-3 text-sm leading-relaxed text-[var(--ink-soft)]">{msg}</p>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {href ? (
          <a href={href} className="rounded-lg bg-[var(--clay)] px-4 py-2.5 text-sm font-medium text-white">
            Text {firstName(f.customer.name)}
          </a>
        ) : (
          <span className="text-sm text-[var(--muted)]">No phone on file</span>
        )}
        {f.customer.phone && (
          <a href={`tel:${f.customer.phone}`} className="rounded-lg border border-[var(--line-strong)] px-4 py-2.5 text-sm">
            Call
          </a>
        )}
        <Mark f={f} result="done" label="Done" strong />
        <Mark f={f} result="skip" label="Skip" />
      </div>
    </li>
  );
}

function Row({ f }: { f: FollowUp }) {
  return (
    <li className="flex items-center justify-between gap-3 rounded-xl border border-[var(--line)] px-4 py-3">
      <div className="min-w-0">
        <Link href={`/admin/clients/${f.customer.id}`} className="font-medium hover:text-[var(--clay)]">
          {f.customer.name}
        </Link>
        <p className="truncate text-sm text-[var(--muted)]">
          {KIND_LABEL[f.kind]} · {new Date(f.due + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}
        </p>
      </div>
      <span className={MONO + " shrink-0 text-xs text-[var(--muted)]"}>{when(f.days)}</span>
    </li>
  );
}

function Mark({ f, result, label, strong }: { f: FollowUp; result: "done" | "skip"; label: string; strong?: boolean }) {
  return (
    <form action={completeFollowUp}>
      <input type="hidden" name="kind" value={f.kind} />
      <input type="hidden" name="result" value={result} />
      <input type="hidden" name="customer_id" value={f.customer.id} />
      <input type="hidden" name="job_id" value={f.job?.id ?? ""} />
      <button
        className={
          "rounded-lg px-4 py-2.5 text-sm " +
          (strong ? "border border-[var(--ink)] font-medium" : "text-[var(--muted)] hover:text-[var(--ink)]")
        }
      >
        {label}
      </button>
    </form>
  );
}
