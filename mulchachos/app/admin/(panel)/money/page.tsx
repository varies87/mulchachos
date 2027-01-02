import { getCustomers, getJobs, getSb } from "@/lib/admin-data";
import CrewPay from "@/components/admin/CrewPay";
import ReceiptUploader from "@/components/admin/ReceiptUploader";
import { saveExpense, deleteExpense, saveLabor, saveJobCost } from "../../tracker-actions";
import { EXPENSE_CATEGORIES, addDays, money, needCosts, todayDallas, type Expense, type Job, type Labor } from "@/lib/tracker";

export const dynamic = "force-dynamic";

const MONO = "font-[family-name:var(--font-mono)]";
const DISPLAY = "font-[family-name:var(--font-display)]";
const input =
  "w-full rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3 py-2.5 text-sm focus:border-[var(--clay)] focus:outline-none";
const label = "mb-1 block text-xs font-medium text-[var(--ink-soft)]";

export default async function MoneyPage() {
  const sb = await getSb();
  const [{ data: e }, { data: l }, jobs, customers] = await Promise.all([
    sb.from("crm_expenses").select("*").order("expense_date", { ascending: false, nullsFirst: true }).order("created_at", { ascending: false }),
    sb.from("crm_labor").select("*"),
    getJobs(),
    getCustomers(),
  ]);
  const expenses = (e ?? []) as Expense[];
  const labor = (l ?? []) as Labor[];
  const names = new Map(customers.map((x) => [x.id, x.name]));
  const whose = Object.fromEntries(jobs.map((x) => [x.id, names.get(x.customer_id) ?? "Job"]));
  const jobById = new Map(jobs.map((x) => [x.id, x]));
  const jobLabel = (x: Job) => `${names.get(x.customer_id) ?? "?"} · ${x.material ?? "Job"}${x.job_date ? " · " + x.job_date.slice(5) : ""}`;

  const month = todayDallas().slice(0, 7);
  const noCost = needCosts(jobs, expenses, addDays(todayDallas(), -90));
  const monthExpenses = expenses.filter((x) => x.expense_date?.startsWith(month));
  const monthSpend = monthExpenses.reduce((s, x) => s + Number(x.amount), 0);

  // Signed links for receipt photos.
  const paths = expenses.map((x) => x.receipt_path).filter((p): p is string => !!p);
  const links = new Map<string, string>();
  if (paths.length) {
    const { data: urls } = await sb.storage.from("receipts").createSignedUrls(paths, 3600);
    for (const u of urls ?? []) if (u.path && u.signedUrl) links.set(u.path, u.signedUrl);
  }

  // Crew pay by person. Lines with no name are grouped so they can be named later.
  const pay = new Map<string, { month: number; all: number; hours: number; lines: Labor[] }>();
  for (const x of labor) {
    const k = x.worker.trim() || "";
    const job = jobById.get(x.job_id);
    const amt = Number(x.hours) * Number(x.rate);
    const cur = pay.get(k) ?? { month: 0, all: 0, hours: 0, lines: [] };
    cur.all += amt;
    cur.lines.push(x);
    cur.hours += Number(x.hours);
    if ((x.work_date ?? job?.job_date)?.startsWith(month)) cur.month += amt;
    pay.set(k, cur);
  }
  const crew = [...pay.entries()].sort((a, b) => b[1].all - a[1].all);
  const unnamed = labor.filter((x) => !x.worker.trim());
  const workers = [...new Set(labor.map((x) => x.worker.trim()).filter(Boolean))];

  return (
    <main className="mx-auto max-w-2xl px-5 py-8">
      <h1 className={DISPLAY + " text-3xl font-extrabold tracking-tight"}>Money</h1>
      <p className="mt-1 text-sm text-[var(--muted)]">Revenue, crew pay and receipts. Crew is paid $20 an hour unless a line says otherwise.</p>

      <Revenue jobs={jobs} today={todayDallas()} />

      <h2 className={DISPLAY + " mt-10 text-lg font-extrabold"}>Crew pay</h2>
      {crew.length === 0 ? (
        <p className="mt-3 rounded-xl border border-dashed border-[var(--line-strong)] p-5 text-center text-[var(--muted)]">
          No crew hours yet. Add them from a job, under Crew.
        </p>
      ) : (
        <ul className="mt-3 space-y-2">
          {crew.map(([name, v]) => (
            <li key={name || "unnamed"} className="rounded-xl border border-[var(--line)] px-4 py-3">
              <div className="flex items-center justify-between gap-3">
              <div>
                <p className={"font-medium " + (name ? "" : "text-[var(--clay)]")}>{name || "No name yet"}</p>
                <p className={MONO + " text-xs text-[var(--muted)]"}>{v.hours} hrs total · {money(v.month)} this month</p>
              </div>
              <p className={MONO + " tnum font-semibold"}>{money(v.all)}</p>
              </div>
              {name && <CrewPay first={name.split(/\s+/)[0]} lines={v.lines} whose={whose} />}
            </li>
          ))}
        </ul>
      )}

      {unnamed.length > 0 && (
        <details className="mt-3 rounded-xl border border-[var(--line)] p-4">
          <summary className="cursor-pointer text-sm text-[var(--clay)]">Name {unnamed.length} unnamed {unnamed.length === 1 ? "line" : "lines"}</summary>
          <datalist id="workers">{workers.map((w) => <option key={w} value={w} />)}</datalist>
          <ul className="mt-3 space-y-3">
            {unnamed.map((x) => {
              const job = jobById.get(x.job_id);
              return (
                <li key={x.id}>
                  <p className="text-xs text-[var(--muted)]">{job ? jobLabel(job) : "Job"} · {x.hours} hrs</p>
                  <form action={saveLabor} className="mt-1 flex gap-2">
                    <input type="hidden" name="id" value={x.id} />
                    <input type="hidden" name="hours" value={x.hours} />
                    <input type="hidden" name="rate" value={x.rate} />
                    <input name="worker" list="workers" placeholder="Name" className={input} />
                    <button className="shrink-0 rounded-lg border border-[var(--ink)] px-4 text-sm font-medium">Save</button>
                  </form>
                </li>
              );
            })}
          </ul>
        </details>
      )}

      {noCost.length > 0 && (
        <section id="costs" className="mt-10 scroll-mt-6">
          <h2 className={DISPLAY + " text-lg font-extrabold"}>What did these cost you?</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">{noCost.length} finished {noCost.length === 1 ? "job has" : "jobs have"} no material cost, so profit can&apos;t be worked out. Type what you paid for mulch or rock. Put 0 if they bought it themselves.</p>
          <ul className="mt-3 space-y-2">
            {noCost.slice(0, 8).map((x) => (
              <li key={x.id} className="rounded-xl border border-[var(--line)] p-3">
                <p className="text-sm font-semibold">{names.get(x.customer_id) ?? "Job"} <span className="font-normal text-[var(--muted)]">· {x.material ?? "Job"} · {money(x.price)}{x.job_date ? ` · ${x.job_date.slice(5).replace("-", "/")}` : ""}</span></p>
                <form action={saveJobCost} className="mt-2 flex gap-2">
                  <input type="hidden" name="id" value={x.id} />
                  <input name="material_cost" required inputMode="decimal" placeholder="Materials $" aria-label={`Material cost for ${names.get(x.customer_id) ?? "this job"}`} className={input} />
                  <button className="min-h-11 shrink-0 rounded-lg border border-[var(--ink)] px-5 text-sm font-medium">Save</button>
                </form>
              </li>
            ))}
          </ul>
          {noCost.length > 8 && <p className="mt-2 text-sm text-[var(--muted)]">{noCost.length - 8} more after these.</p>}
        </section>
      )}

      <h2 className={DISPLAY + " mt-10 text-lg font-extrabold"}>Receipts</h2>
      <p className={MONO + " mt-1 text-sm text-[var(--muted)]"}>{money(monthSpend)} spent this month</p>
      <div className="mt-3"><ReceiptUploader /></div>

      <ul className="mt-5 space-y-3">
        {expenses.map((x) => (
          <li key={x.id} className="rounded-xl border border-[var(--line)] p-4">
            <div className="flex items-baseline justify-between gap-3">
              <p className="font-semibold">{x.vendor || "Unknown vendor"}</p>
              <p className={MONO + " tnum font-semibold " + (Number(x.amount) === 0 ? "text-[var(--clay)]" : "")}>{money(Number(x.amount))}</p>
            </div>
            <p className="mt-1 text-sm text-[var(--ink-soft)]">
              {[x.expense_date, x.category, x.job_id && jobById.get(x.job_id) ? jobLabel(jobById.get(x.job_id)!) : null].filter(Boolean).join(" · ") || "Needs details"}
            </p>
            {x.notes && <p className="mt-1 text-sm text-[var(--muted)]">{x.notes}</p>}
            <div className="mt-2 flex items-center gap-4 text-sm">
              {x.receipt_path && links.get(x.receipt_path) && (
                <a href={links.get(x.receipt_path)} target="_blank" className="text-[var(--clay)]">View receipt</a>
              )}
            </div>
            <details className="mt-2">
              <summary className="cursor-pointer text-sm text-[var(--clay)]">Edit</summary>
              <form action={saveExpense} className="mt-3 grid gap-3">
                <input type="hidden" name="id" value={x.id} />
                <div className="grid gap-3 sm:grid-cols-2">
                  <div><label className={label}>Vendor</label><input name="vendor" defaultValue={x.vendor ?? ""} className={input} /></div>
                  <div><label className={label}>Date</label><input name="expense_date" type="date" defaultValue={x.expense_date ?? ""} className={input} /></div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div><label className={label}>Total ($)</label><input name="amount" type="number" step="0.01" min="0" defaultValue={x.amount} className={input} /></div>
                  <div><label className={label}>Category</label>
                    <select name="category" defaultValue={x.category ?? ""} className={input}>
                      <option value="">Pick one</option>
                      {EXPENSE_CATEGORIES.map((k) => <option key={k}>{k}</option>)}
                    </select></div>
                </div>
                <div><label className={label}>Which job (optional)</label>
                  <select name="job_id" defaultValue={x.job_id ?? ""} className={input}>
                    <option value="">General, not for one job</option>
                    {jobs.filter((q) => q.status !== "Cancelled").map((q) => <option key={q.id} value={q.id}>{jobLabel(q)}</option>)}
                  </select></div>
                <div><label className={label}>Notes</label><input name="notes" defaultValue={x.notes ?? ""} className={input} /></div>
                <button className="rounded-lg bg-[var(--clay)] px-5 py-3 font-medium text-white">Save</button>
              </form>
              <form action={deleteExpense} className="mt-2">
                <input type="hidden" name="id" value={x.id} />
                <input type="hidden" name="receipt_path" value={x.receipt_path ?? ""} />
                <button className="text-sm text-[var(--danger)]">Delete this receipt</button>
              </form>
            </details>
          </li>
        ))}
        {expenses.length === 0 && (
          <li className="rounded-xl border border-dashed border-[var(--line-strong)] p-5 text-center text-[var(--muted)]">No receipts yet. Tap Add receipts.</li>
        )}
      </ul>
    </main>
  );
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Finished work by year, then this year against last year month by month. */
function Revenue({ jobs, today }: { jobs: Job[]; today: string }) {
  const done = jobs.filter((x) => x.status === "Completed" && x.job_date);
  const sum = (prefix: string) => done.filter((x) => x.job_date!.startsWith(prefix)).reduce((s, x) => s + (x.price ?? 0), 0);
  const year = Number(today.slice(0, 4));
  const years = [year, year - 1, year - 2].map((y) => ({ y, total: sum(String(y)), n: done.filter((x) => x.job_date!.startsWith(String(y))).length })).filter((q) => q.n > 0);
  const rows = MONTHS.map((m, i) => {
    const mm = String(i + 1).padStart(2, "0");
    return { m, now: sum(`${year}-${mm}`), before: sum(`${year - 1}-${mm}`) };
  });
  const max = Math.max(1, ...rows.flatMap((r) => [r.now, r.before]));
  const noPrice = done.filter((x) => x.price == null).length;

  return (
    <section className="mt-7">
      <h2 className={DISPLAY + " text-lg font-extrabold"}>Revenue</h2>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {years.map((q) => (
          <div key={q.y} className="rounded-xl border border-[var(--line)] p-3">
            <p className="text-xs text-[var(--muted)]">{q.y}</p>
            <p className={MONO + " tnum mt-1 text-xl font-extrabold"}>{money(q.total)}</p>
            <p className="text-xs text-[var(--muted)]">{q.n} {q.n === 1 ? "job" : "jobs"}</p>
          </div>
        ))}
      </div>
      <details className="mt-3 rounded-xl border border-[var(--line)] p-4">
        <summary className="cursor-pointer text-sm text-[var(--clay)]">By month, {year} against {year - 1}</summary>
        <ul className="mt-4 space-y-3">
          {rows.map((r) => (
            <li key={r.m} className="grid grid-cols-[2.5rem_1fr_auto] items-center gap-3 text-xs">
              <span className="text-[var(--muted)]">{r.m}</span>
              <span className="space-y-1">
                <i className="block h-2 rounded bg-[var(--clay)]" style={{ width: `${(r.now / max) * 100}%` }} />
                <i className="block h-2 rounded bg-[var(--line-strong)]" style={{ width: `${(r.before / max) * 100}%` }} />
              </span>
              <span className={MONO + " tnum text-right"}>{money(r.now)}<span className="block text-[var(--muted)]">{money(r.before)}</span></span>
            </li>
          ))}
        </ul>
      </details>
      {noPrice > 0 && <p className="mt-2 text-xs text-[var(--muted)]">{noPrice} finished jobs have no price on file, so the real totals are higher.</p>}
    </section>
  );
}
