import Link from "next/link";
import type { getSb } from "@/lib/admin-data";
import { approveCrew, approveVisit } from "@/app/admin/crew-actions";
import { LABOR_RATE, money, type Job } from "@/lib/tracker";
import type { CrewReport } from "@/lib/crew";

export interface Done {
  job: Job & { crm_customers: { name: string } | null };
  visit: boolean; reports: (CrewReport & { who: string })[]; waiting: string[]; photos: string[];
}

/** Jobs where the crew sent their hours or an estimate and Harrison hasn't checked them. All of them, or just these jobs. */
export async function loadCrewDone(sb: Awaited<ReturnType<typeof getSb>>, only?: string[]): Promise<Done[]> {
  if (only && only.length === 0) return [];
  const q = sb.from("crm_crew_reports").select("*").is("approved_at", null).order("sent_at");
  const { data: open } = await (only ? q.in("job_id", only) : q);
  if (!open?.length) return [];
  const ids = [...new Set(open.map((r) => r.job_id as string))];
  const cards = [...new Set(open.map((r) => `${r.job_id}|${r.visit}`))].map((k) => ({ id: k.split("|")[0], visit: k.endsWith("|true") }));
  const [{ data: jobs }, { data: crew }, { data: on }, { data: all }, { data: pics }] = await Promise.all([
    sb.from("crm_jobs").select("*,crm_customers(name)").in("id", ids),
    sb.from("crm_crew").select("id,name"),
    sb.from("crm_job_crew").select("*").in("job_id", ids),
    sb.from("crm_crew_reports").select("job_id,crew_id,visit").in("job_id", ids),
    sb.from("crm_crew_photos").select("job_id,path,visit").in("job_id", ids).eq("uploaded", true),
  ]);
  const { data: urls } = pics?.length ? await sb.storage.from("job-photos").createSignedUrls(pics.map((p) => p.path), 3600) : { data: [] };
  const name = (id: string) => crew?.find((c) => c.id === id)?.name.split(/\s+/)[0] ?? "Crew";
  return cards.flatMap(({ id, visit }) => {
    const job = jobs?.find((j) => j.id === id) as Done["job"] | undefined;
    if (!job) return [];
    return [{
      job, visit,
      reports: (open as CrewReport[]).filter((r) => r.job_id === id && r.visit === visit).map((r) => ({ ...r, who: name(r.crew_id) })),
      waiting: (on ?? []).filter((o) => o.job_id === id && o.answer !== "out" && (job.appointment_type === "estimate") === visit && !all?.some((r) => r.job_id === id && r.crew_id === o.crew_id && r.visit === visit)).map((o) => name(o.crew_id)),
      photos: (pics ?? []).filter((p) => p.job_id === id && p.visit === visit).map((p) => urls?.find((u) => u.path === p.path)?.signedUrl).filter((u): u is string => !!u),
    }];
  });
}

const F = "mt-1 block w-full rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3 py-2.5 text-sm";
const L = "text-xs text-[var(--muted)]";

export default function CrewDone({ d }: { d: Done }) {
  const { job, reports, waiting, photos } = d;
  if (d.visit) return <VisitDone d={d} />;
  const used = reports.filter((r) => r.amount != null).sort((a, b) => Number(b.amount) - Number(a.amount))[0];
  const hours = reports.reduce((s, r) => s + Number(r.hours), 0);
  return (
    <li className="rounded-xl border border-[var(--line)] p-4">
      <Link href={`/admin/clients/${job.customer_id}`} className="text-lg font-semibold">{job.crm_customers?.name ?? "Unknown"}</Link>
      <p className="text-sm text-[var(--ink-soft)]">
        {reports.map((r) => `${r.who}: ${Number(r.hours)} hr${r.amount != null ? `, ${Number(r.amount)} ${r.unit}` : ""}`).join(" · ")}
      </p>
      {reports.map((r) => {
        const off = r.clock_hours != null && Math.abs(Number(r.clock_hours) - Number(r.hours)) > 0.25;
        return <p key={"c" + r.id} className={"text-sm " + (off ? "text-[var(--amber)]" : "text-[var(--muted)]")}>{r.clock_hours == null ? `${r.who} typed his hours in. He didn't clock in.` : off ? `${r.who}'s clock says ${Number(r.clock_hours)} hr. He put ${Number(r.hours)}.` : `${r.who}'s hours match the clock.`}</p>;
      })}
      {reports.filter((r) => r.note).map((r) => <p key={r.id} className="mt-2 text-sm">{r.who} says: {r.note}</p>)}
      {waiting.length > 0 && <p className="mt-2 text-sm text-[var(--amber)]">Still waiting on {waiting.join(" and ")}.</p>}
      {photos.length > 0 && (
        <div className="mt-3 flex gap-2 overflow-x-auto">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {photos.map((u) => <a key={u} href={u} target="_blank" rel="noreferrer" className="shrink-0"><img src={u} alt="Finished job" className="h-20 w-20 rounded-lg object-cover" /></a>)}
        </div>
      )}
      <form action={approveCrew} className="mt-3 grid grid-cols-2 gap-3">
        <input type="hidden" name="job_id" value={job.id} />
        <input type="hidden" name="unit" value={used?.unit ?? "bags"} />
        {reports.map((r) => <input key={r.id} type="hidden" name="report" value={r.id} />)}
        <label className={L}>Final price<input name="price" type="number" inputMode="decimal" step="0.01" min="0" defaultValue={job.price ?? ""} placeholder="$" className={F} /></label>
        <label className={L}>Paid with
          <select name="payment_method" defaultValue={job.payment_method ?? ""} className={F}>
            <option value="">Not paid yet</option>
            {["Zelle", "Venmo", "Check", "Cash", "Card", "Other"].map((m) => <option key={m}>{m}</option>)}
          </select>
        </label>
        <label className={L}>Materials cost you<input name="material_cost" type="number" inputMode="decimal" step="0.01" min="0" defaultValue={job.material_cost ?? ""} placeholder="$" className={F} /></label>
        <label className={L}>{used?.unit === "yards" ? "Yards used" : "Bags used"}<input name="amount" type="number" inputMode="decimal" step="0.01" min="0" defaultValue={used?.amount != null ? Number(used.amount) : ""} className={F} /></label>
        {reports.map((r) => <label key={r.id} className={L}>{r.who}&apos;s hours<input name={"hours_" + r.id} type="number" inputMode="decimal" step="0.25" min="0" defaultValue={Number(r.hours)} className={F} /></label>)}
        <div className="col-span-2 flex flex-wrap items-center gap-3">
          <button className="rounded-lg bg-[var(--clay)] px-5 py-3 text-sm font-medium text-white">Looks right, save it</button>
          <span className={L}>Crew pay {money(hours * LABOR_RATE)} at ${LABOR_RATE}/hr</span>
        </div>
      </form>
    </li>
  );
}

/** An estimate visit: what he measured, one hour of pay, and a price if Harrison has one. */
function VisitDone({ d: { job, reports, waiting, photos } }: { d: Done }) {
  return (
    <li className="rounded-xl border border-l-4 border-[var(--line)] border-l-[var(--amber)] p-4">
      <div className="flex items-baseline justify-between gap-3">
        <Link href={`/admin/clients/${job.customer_id}`} className="text-lg font-semibold">{job.crm_customers?.name ?? "Unknown"}</Link>
        <span className="rounded-full bg-[var(--amber-bg)] px-2.5 py-1 text-xs text-[var(--amber)]">Estimate</span>
      </div>
      {reports.map((r) => (
        <div key={r.id} className="mt-1 text-sm">
          <p className="text-[var(--ink-soft)]">{r.who} went out{r.amount != null ? ` and thinks it needs ${Number(r.amount)} ${r.unit}` : ""}.</p>
          {r.note && <p className="mt-2 whitespace-pre-line">{r.who} says: {r.note}</p>}
        </div>
      ))}
      {waiting.length > 0 && <p className="mt-2 text-sm text-[var(--amber)]">Still waiting on {waiting.join(" and ")}. Approving this closes the visit.</p>}
      {photos.length > 0 && (
        <div className="mt-3 flex gap-2 overflow-x-auto">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {photos.map((u) => <a key={u} href={u} target="_blank" rel="noreferrer" className="shrink-0"><img src={u} alt="Estimate visit" className="h-20 w-20 rounded-lg object-cover" /></a>)}
        </div>
      )}
      <form action={approveVisit} className="mt-3 grid gap-3">
        <input type="hidden" name="job_id" value={job.id} />
        {reports.map((r) => <input key={r.id} type="hidden" name="report" value={r.id} />)}
        <label className={L}>Your price, if you know it<input name="price" type="number" inputMode="decimal" step="0.01" min="0" defaultValue={job.price ?? ""} placeholder="$" className={F} /></label>
        <div className="flex flex-wrap items-center gap-3">
          <button className="rounded-lg bg-[var(--clay)] px-5 py-3 text-sm font-medium text-white">Approve visit</button>
          <span className={L}>Pays {reports.map((r) => r.who).join(" and ")} 1 hour{reports.length > 1 ? " each" : ""} ({money(reports.length * LABOR_RATE)})</span>
        </div>
      </form>
    </li>
  );
}
