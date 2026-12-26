import Link from "next/link";
import { supabaseServer } from "@/lib/supabase-server";
import { saveCustomer } from "../../tracker-actions";
import { money, type Customer, type Job } from "@/lib/tracker";

export const dynamic = "force-dynamic";

const MONO = "font-[family-name:var(--font-mono)]";
const DISPLAY = "font-[family-name:var(--font-display)]";
const input =
  "w-full rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3 py-2.5 text-sm focus:border-[var(--clay)] focus:outline-none";

export default async function ClientsPage() {
  const sb = await supabaseServer();
  const [{ data: c }, { data: j }] = await Promise.all([
    sb.from("crm_customers").select("*").order("name"),
    sb.from("crm_jobs").select("*"),
  ]);
  const customers = (c ?? []) as Customer[];
  const jobs = (j ?? []) as Job[];

  const rows = customers
    .map((cu) => {
      const mine = jobs.filter((x) => x.customer_id === cu.id);
      const done = mine.filter((x) => x.status === "Completed");
      const open = mine.filter((x) => x.status === "Quoted" || x.status === "Scheduled");
      return {
        cu,
        spent: done.reduce((s, x) => s + (x.price ?? 0), 0),
        done: done.length,
        open,
        unpaid: done.filter((x) => !x.paid).reduce((s, x) => s + (x.price ?? 0), 0),
        last: done.map((x) => x.job_date ?? "").sort().at(-1) ?? "",
      };
    })
    // Customers with work in motion first, then biggest spenders.
    .sort((a, b) => b.open.length - a.open.length || b.spent - a.spent || a.cu.name.localeCompare(b.cu.name));

  const revenue = rows.reduce((s, r) => s + r.spent, 0);
  const completed = jobs.filter((x) => x.status === "Completed").length;

  return (
    <main className="mx-auto max-w-2xl px-5 py-8">
      <h1 className={DISPLAY + " text-3xl font-extrabold tracking-tight"}>Clients</h1>
      <p className="mt-2 text-[var(--ink-soft)]">
        {customers.length} on the books, {completed} jobs done, {money(revenue)} earned.
      </p>

      <ul className="mt-6 space-y-3">
        {rows.map(({ cu, spent, done, open, unpaid, last }) => (
          <li key={cu.id}>
            <Link href={`/admin/clients/${cu.id}`} className="block rounded-xl border border-[var(--line)] p-4 transition-colors hover:border-[var(--clay)]">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-lg font-semibold">{cu.name}</h2>
                <span className={MONO + " tnum text-sm font-semibold"}>{done > 0 ? money(spent) : ""}</span>
              </div>
              <p className="mt-0.5 text-sm text-[var(--muted)]">
                {[cu.address, cu.phone].filter(Boolean).join(" · ") || "No contact info yet"}
              </p>
              <div className="mt-2 flex flex-wrap gap-2 text-xs">
                {done > 0 && <Chip>{done} {done === 1 ? "job" : "jobs"} done{last ? `, last ${new Date(last + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}` : ""}</Chip>}
                {open.map((o) => (
                  <Chip key={o.id} tone="clay">{o.status}{o.price ? ` ${money(o.price)}` : ""}</Chip>
                ))}
                {unpaid > 0 && <Chip tone="clay">Unpaid {money(unpaid)}</Chip>}
                {done > 0 && !cu.left_review && <Chip>No review yet</Chip>}
                {cu.left_review && <Chip tone="green">Left a review</Chip>}
              </div>
            </Link>
          </li>
        ))}
      </ul>

      <details className="mt-8 rounded-xl border border-dashed border-[var(--line-strong)] p-4">
        <summary className="cursor-pointer text-sm text-[var(--muted)]">Add a client</summary>
        <form action={saveCustomer} className="mt-4 grid gap-3">
          <input name="name" required placeholder="Name" className={input} />
          <input name="phone" type="tel" placeholder="Phone" className={input} />
          <input name="email" type="email" placeholder="Email" className={input} />
          <input name="address" placeholder="Street address" className={input} />
          <input name="lead_source" placeholder="Where they found you" className={input} />
          <textarea name="notes" rows={2} placeholder="Notes" className={input} />
          <button className="rounded-lg bg-[var(--clay)] px-5 py-3 font-medium text-white">Add client</button>
        </form>
      </details>
    </main>
  );
}

function Chip({ children, tone }: { children: React.ReactNode; tone?: "clay" | "green" }) {
  const cls =
    tone === "clay"
      ? "bg-[var(--paper-deep)] text-[var(--clay-deep)]"
      : tone === "green"
        ? "bg-[var(--success-bg)] text-[var(--success)]"
        : "border border-[var(--line)] text-[var(--ink-soft)]";
  return <span className={"rounded-full px-2.5 py-1 " + cls}>{children}</span>;
}
