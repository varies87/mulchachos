import { finishJob, acceptQuote } from "@/app/admin/tracker-actions";
import { LABOR_RATE, type Job } from "@/lib/tracker";

const METHODS = ["Zelle", "Venmo", "Check", "Cash", "Card", "Other"];
const FIELD = "mt-1 block rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3 py-2.5 text-sm ";
const BTN = "rounded-lg px-4 py-2.5 text-sm font-medium ";

/** The two things that happen to every job, without opening the edit form. */
export default function JobActions({ job }: { job: Job }) {
  if (job.status !== "Quoted" && job.status !== "Scheduled") return null;
  const ids = (
    <>
      <input type="hidden" name="job_id" value={job.id} />
      <input type="hidden" name="customer_id" value={job.customer_id} />
    </>
  );
  return (
    <div className="mt-3 flex flex-wrap items-start gap-2">
      {job.status === "Quoted" && (
        <form action={acceptQuote}>{ids}<button className={BTN + "bg-[var(--success)] text-[var(--on-success)]"}>They said yes</button></form>
      )}
      <details>
        <summary className={BTN + "cursor-pointer list-none border border-[var(--line-strong)]"}>Job&apos;s done</summary>
        <form action={finishJob} className="mt-3 flex flex-wrap items-end gap-2">
          {ids}
          <label className="text-xs text-[var(--muted)]">
            Final price
            <input name="price" type="number" step="0.01" min="0" defaultValue={job.price ?? ""} className="mt-1 block w-28 rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3 py-2.5 text-sm" />
          </label>
          <label className="text-xs text-[var(--muted)]">
            Paid with
            <select name="payment_method" defaultValue="" className="mt-1 block rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3 py-2.5 text-sm">
              <option value="">Not paid yet</option>
              {METHODS.map((m) => <option key={m}>{m}</option>)}
            </select>
          </label>
          <div className="flex w-full flex-wrap items-end gap-2">
            <label className="text-xs text-[var(--muted)]">
              Materials cost you
              <input name="material_cost" type="number" inputMode="decimal" step="0.01" min="0" defaultValue={job.material_cost ?? ""} placeholder="$" className={FIELD + "w-32"} />
            </label>
            <label className="text-xs text-[var(--muted)]">
              Crew hours
              <input name="hours" type="number" inputMode="decimal" step="0.25" min="0" placeholder={`at $${LABOR_RATE}/hr`} className={FIELD + "w-28"} />
            </label>
            <label className="text-xs text-[var(--muted)]">
              Who
              <input name="worker" autoComplete="off" className={FIELD + "w-28"} />
            </label>
          </div>
          <p className="w-full text-xs text-[var(--muted)]">Costs are optional. With them, you see what you kept.</p>
          <button className={BTN + "bg-[var(--clay)] text-white"}>Save</button>
        </form>
      </details>
    </div>
  );
}
