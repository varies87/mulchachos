import { supabaseServer } from "@/lib/supabase-server";
import ReceiptUploader from "@/components/admin/ReceiptUploader";
import { saveExpense, deleteExpense, saveLabor } from "../../tracker-actions";
import { EXPENSE_CATEGORIES, money, todayDallas, type Customer, type Expense, type Job, type Labor } from "@/lib/tracker";

export const dynamic = "force-dynamic";

const MONO = "font-[family-name:var(--font-mono)]";
const DISPLAY = "font-[family-name:var(--font-display)]";
const input =
  "w-full rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3 py-2.5 text-sm focus:border-[var(--clay)] focus:outline-none";
const label = "mb-1 block text-xs uppercase tracking-wider text-[var(--muted)]";

export default async function MoneyPage() {
  const sb = await supabaseServer();
  const [{ data: e }, { data: l }, { data: j }, { data: c }] = await Promise.all([
    sb.from("crm_expenses").select("*").order("expense_date", { ascending: false, nullsFirst: true }).order("created_at", { ascending: false }),
    sb.from("crm_labor").select("*"),
    sb.from("crm_jobs").select("*"),
    sb.from("crm_customers").select("id,name"),
  ]);
  const expenses = (e ?? []) as Expense[];
  const labor = (l ?? []) as Labor[];
  const jobs = (j ?? []) as Job[];
  const names = new Map(((c ?? []) as Pick<Customer, "id" | "name">[]).map((x) => [x.id, x.name]));
  const jobById = new Map(jobs.map((x) => [x.id, x]));
  const jobLabel = (x: Job) => `${names.get(x.customer_id) ?? "?"} · ${x.material ?? "Job"}${x.job_date ? " · " + x.job_date.slice(5) : ""}`;

  const month = todayDallas().slice(0, 7);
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
  const pay = new Map<string, { month: number; all: number; hours: number }>();
  for (const x of labor) {
    const k = x.worker.trim() || "";
    const job = jobById.get(x.job_id);
    const amt = Number(x.hours) * Number(x.rate);
    const cur = pay.get(k) ?? { month: 0, all: 0, hours: 0 };
    cur.all += amt;
    cur.hours += Number(x.hours);
    if (job?.job_date?.startsWith(month)) cur.month += amt;
    pay.set(k, cur);
  }
  const crew = [...pay.entries()].sort((a, b) => b[1].all - a[1].all);
  const unnamed = labor.filter((x) => !x.worker.trim());
  const workers = [...new Set(labor.map((x) => x.worker.trim()).filter(Boolean))];

  return (
    <main className="mx-auto max-w-2xl px-5 py-8">
      <h1 className={DISPLAY + " text-3xl font-extrabold tracking-tight"}>Money</h1>
      <p className="mt-1 text-sm text-[var(--muted)]">Receipts and crew pay. Crew is paid $20 an hour unless a line says otherwise.</p>

      <h2 className={DISPLAY + " mt-8 text-lg font-extrabold"}>Crew pay</h2>
      {crew.length === 0 ? (
        <p className="mt-3 rounded-xl border border-dashed border-[var(--line-strong)] p-5 text-center text-[var(--muted)]">
          No crew hours yet. Add them from a job, under Crew.
        </p>
      ) : (
        <ul className="mt-3 space-y-2">
          {crew.map(([name, v]) => (
            <li key={name || "unnamed"} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--line)] px-4 py-3">
              <div>
                <p className={"font-medium " + (name ? "" : "text-[var(--clay)]")}>{name || "No name yet"}</p>
                <p className={MONO + " text-xs text-[var(--muted)]"}>{v.hours} hrs total · {money(v.month)} this month</p>
              </div>
              <p className={MONO + " tnum font-semibold"}>{money(v.all)}</p>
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
