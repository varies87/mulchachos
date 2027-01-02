import Link from "next/link";
import { notFound } from "next/navigation";
import { getCustomers, getJobs, getSb } from "@/lib/admin-data";
import JobPhotoUploader from "@/components/admin/JobPhotoUploader";
import EmailQuote from "@/components/admin/EmailQuote";
import ConfirmDelete from "@/components/admin/ConfirmDelete";
import Timeline from "@/components/admin/Timeline";
import { relationships } from "@/lib/lifecycle";
import PayText from "@/components/admin/PayText";
import CrewDone, { loadCrewDone } from "@/components/admin/CrewDone";
import JobActions from "@/components/admin/JobActions";
import { tidyNotes } from "@/lib/people";
import QuoteLog, { type QuoteLogRow } from "@/components/admin/QuoteLog";
import { deleteJob, deleteClient, saveCustomer, saveJob, addLabor, saveLabor, deleteLabor, deleteJobPhoto } from "../../../tracker-actions";
import { firstName, greeting, jobLabel, money, profit, type Customer, type Expense, type Job, type Labor } from "@/lib/tracker";

export const dynamic = "force-dynamic";

const MONO = "font-[family-name:var(--font-mono)]";
const DISPLAY = "font-[family-name:var(--font-display)]";
const input =
  "w-full rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3 py-2.5 text-sm focus:border-[var(--clay)] focus:outline-none";
const label = "mb-1 block text-xs font-medium text-[var(--ink-soft)]";
const STATUSES = ["Quoted", "Scheduled", "Completed", "Cancelled"];
const METHODS = ["", "Venmo", "Zelle", "Check", "Cash", "Card", "Other"];

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sb = await getSb();
  // Everything at once instead of one after another.
  const [list, allJobs, { data: lab }, { data: ql }] = await Promise.all([
    getCustomers(),
    getJobs(),
    sb.from("crm_labor").select("*").order("created_at"),
    sb.from("crm_quotes").select("*").eq("customer_id", id).order("created_at", { ascending: false }),
  ]);
  const cu = list.find((x) => x.id === id);
  if (!cu) notFound();
  // Undated jobs first, then newest.
  const jobs = allJobs
    .filter((x) => x.customer_id === id)
    .sort((a, b) => (b.job_date ?? "9999").localeCompare(a.job_date ?? "9999"));
  const jobIds = jobs.map((x) => x.id);
  const allLabor = (lab ?? []) as Labor[];
  const labor = allLabor.filter((l) => jobIds.includes(l.job_id));
  const workerNames = [...new Set(allLabor.map((w) => w.worker.trim()).filter(Boolean))];

  const [{ data: exp }, { data: ph }, crewDone] = await Promise.all([
    sb.from("crm_expenses").select("*").in("job_id", jobIds),
    sb.from("crm_job_photos").select("*").in("job_id", jobIds).order("created_at"),
    loadCrewDone(sb, jobIds),
  ]);
  const expenses = (exp ?? []) as Expense[];
  const photos = (ph ?? []) as { id: string; job_id: string; path: string; kind: "before" | "after" }[];
  const photoUrls = new Map<string, string>();
  if (photos.length) {
    const { data: urls } = await sb.storage.from("job-photos").createSignedUrls(photos.map((p) => p.path), 3600);
    for (const u of urls ?? []) if (u.path && u.signedUrl) photoUrls.set(u.path, u.signedUrl);
  }
  const quoteRows: QuoteLogRow[] = (ql ?? []).map((r) => ({
    id: r.id as string,
    customerId: id,
    name: cu.name,
    total: Number(r.total),
    via: r.via as "email" | "saved" | "text",
    sentTo: (r.sent_to as string | null) ?? null,
    createdAt: r.created_at as string,
    url: `/quote/${r.key}`,
    acceptedAt: (r.accepted_at as string | null) ?? null,
  }));

  // Work in motion first and always in full. Finished jobs fold their extras away, and old ones fold away whole.
  const isOpen = (x: Job) => x.status === "Quoted" || x.status === "Scheduled";
  const active = jobs.filter(isOpen);
  const past = jobs.filter((x) => !isOpen(x));
  const card = (x: Job) => (
          <li key={x.id} className="rounded-xl border border-[var(--line)] p-4">
            <div className="flex items-baseline justify-between gap-3">
              <p className="font-semibold">{x.material ?? "Job"}{x.job_date ? ` · ${new Date(x.job_date + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}` : ""}</p>
              <p className={MONO + " tnum font-semibold"}>{money(x.price)}</p>
            </div>
            <p className="mt-1 text-sm text-[var(--ink-soft)]">{x.detail}</p>
            <p className="mt-2 text-xs">
              <span className="rounded-full bg-[var(--paper-deep)] px-2.5 py-1 text-[var(--clay-deep)]">{jobLabel(x, (ql ?? []).find((r) => r.job_id === x.id) as { via: string } | undefined)}</span>
              {x.status === "Completed" && (
                <span className={"ml-2 " + (x.paid ? "text-[var(--success)]" : "text-[var(--danger)]")}>
                  {x.paid ? "Paid" : "Not paid yet"}
                </span>
              )}
            </p>
            {(() => {
              const pr = profit(x, labor.filter((q) => q.job_id === x.id), expenses.filter((q) => q.job_id === x.id));
              return pr ? (
                <p className={MONO + " tnum mt-2 text-xs text-[var(--muted)]"}>
                  Profit {money(pr.amount)} ({Math.round(pr.margin * 100)}%)
                </p>
              ) : null;
            })()}
            {tidyNotes(x.notes) && <p className="mt-2 text-sm text-[var(--muted)]">{tidyNotes(x.notes)}</p>}
            {x.visited_on && x.quote_notes && <p className="mt-3 whitespace-pre-line rounded-lg bg-[var(--paper-deep)] p-3 text-sm">{x.quote_notes}</p>}
            {crewDone.some((d) => d.job.id === x.id)
              ? <ul className="mt-3 space-y-3">{crewDone.filter((d) => d.job.id === x.id).map((d) => <CrewDone key={d.job.id + d.visit} d={d} />)}</ul>
              : !x.visit_for && <JobActions job={x} />}
            {x.status === "Completed" && x.paid && (x.price ?? 0) > 0 && x.invoice_key && <a href={`/invoice/${x.invoice_key}`} target="_blank" className="mt-2 inline-block py-1 text-sm underline underline-offset-4">Invoice</a>}
            {x.status === "Completed" && !x.paid && <div className="mt-3"><PayText job={x} customer={{ id: cu.id, name: cu.name, phone: cu.phone, no_texts: cu.no_texts }} /></div>}
            {isOpen(x) ? (
              <>
            <Crew job={x} customerId={cu.id} lines={labor.filter((q) => q.job_id === x.id)} workers={workerNames} />
            {photos.filter((p) => p.job_id === x.id).length > 0 && (
              <div className="mt-3 grid grid-cols-3 gap-2">
                {photos.filter((p) => p.job_id === x.id).map((p) => (
                  <div key={p.id} className="relative">
                    <a href={photoUrls.get(p.path)} target="_blank">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={photoUrls.get(p.path)} alt={p.kind} className="aspect-square w-full rounded-lg object-cover" />
                    </a>
                    <span className="absolute left-1 top-1 rounded bg-black/60 px-1.5 py-0.5 text-[10px] uppercase text-white">{p.kind}</span>
                    <form action={deleteJobPhoto} className="absolute right-1 top-1">
                      <input type="hidden" name="id" value={p.id} />
                      <input type="hidden" name="path" value={p.path} />
                      <input type="hidden" name="customer_id" value={cu.id} />
                      <button aria-label="Delete photo" className="rounded bg-black/60 px-1.5 text-xs text-white">✕</button>
                    </form>
                  </div>
                ))}
              </div>
            )}
            <JobPhotoUploader jobId={x.id} customerId={cu.id} />
            {!x.visit_for && (x.status === "Quoted" || x.status === "Scheduled") && (
              <EmailQuote
                customerId={cu.id}
                jobId={x.id}
                email={cu.email ?? ""}
                defaultSubject={`Your quote from Preston Hollow Mulchachos`}
                defaultBody={quoteBody(cu, x)}
                initialNotes={x.quote_notes ?? ""}
                initialDraft={x.quote_draft ?? null}
                jobPrice={x.price}
                phone={cu.phone ?? ""}
                firstName={firstName(cu.name)}
                initialItem={(x.detail || x.material || "").replace(/\s*\(.*?\)/g, "").trim()}
              />
            )}
            <details className="mt-3">
              <summary className="cursor-pointer text-sm text-[var(--clay)]">Edit</summary>
              <JobForm customerId={cu.id} job={x} />
            </details>
            <ConfirmDelete
              label="Delete this job"
              warning="Delete this job along with its crew lines and photos? This can't be undone."
              onDelete={deleteJob.bind(null, x.id, cu.id)}
            />
              </>
            ) : (
              <details className="mt-3">
                <summary className="flex min-h-11 cursor-pointer items-center text-sm text-[var(--clay)]">Crew, photos and edit</summary>
            <Crew job={x} customerId={cu.id} lines={labor.filter((q) => q.job_id === x.id)} workers={workerNames} />
            {photos.filter((p) => p.job_id === x.id).length > 0 && (
              <div className="mt-3 grid grid-cols-3 gap-2">
                {photos.filter((p) => p.job_id === x.id).map((p) => (
                  <div key={p.id} className="relative">
                    <a href={photoUrls.get(p.path)} target="_blank">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={photoUrls.get(p.path)} alt={p.kind} className="aspect-square w-full rounded-lg object-cover" />
                    </a>
                    <span className="absolute left-1 top-1 rounded bg-black/60 px-1.5 py-0.5 text-[10px] uppercase text-white">{p.kind}</span>
                    <form action={deleteJobPhoto} className="absolute right-1 top-1">
                      <input type="hidden" name="id" value={p.id} />
                      <input type="hidden" name="path" value={p.path} />
                      <input type="hidden" name="customer_id" value={cu.id} />
                      <button aria-label="Delete photo" className="rounded bg-black/60 px-1.5 text-xs text-white">✕</button>
                    </form>
                  </div>
                ))}
              </div>
            )}
            <JobPhotoUploader jobId={x.id} customerId={cu.id} />
            <details className="mt-3">
              <summary className="cursor-pointer text-sm text-[var(--clay)]">Edit</summary>
              <JobForm customerId={cu.id} job={x} />
            </details>
            <ConfirmDelete
              label="Delete this job"
              warning="Delete this job along with its crew lines and photos? This can't be undone."
              onDelete={deleteJob.bind(null, x.id, cu.id)}
            />
              </details>
            )}
          </li>
  );
  const about = [cu.preferences, cu.future_projects ? `Wants next: ${cu.future_projects}` : null, tidyNotes(cu.notes)].filter(Boolean) as string[];

  return (
    <main className="mx-auto max-w-2xl px-5 py-8">
      <Link href="/admin/clients" className="text-sm text-[var(--muted)] hover:text-[var(--ink)]">
        ← People
      </Link>
      <h1 className={DISPLAY + " mt-3 text-3xl font-extrabold tracking-tight"}>{cu.name}</h1>
      <p className={MONO + " mt-1 text-sm"}>
        {cu.phone && (
          <a href={`tel:${cu.phone}`} className="text-[var(--clay)]">
            {cu.phone}
          </a>
        )}
        {cu.phone && cu.email && <span className="text-[var(--muted)]"> · </span>}
        {cu.email && (
          <a href={`mailto:${cu.email}`} className="text-[var(--clay)]">
            {cu.email}
          </a>
        )}
      </p>
      {cu.address && <p className="mt-1 text-sm text-[var(--ink-soft)]">{cu.address}</p>}
      {about.length > 0 && <p className="mt-3 whitespace-pre-line rounded-lg bg-[var(--paper-deep)] p-3 text-sm">{about.join("\n")}</p>}
      <Timeline customer={cu} jobs={jobs} rel={relationships([cu], jobs).get(cu.id)!} />

      <QuoteLog rows={quoteRows} />

      <h2 className={DISPLAY + " mt-8 text-lg font-extrabold"}>Jobs</h2>
      <ul className="mt-3 space-y-3">{[...active, ...past.slice(0, 3)].map(card)}</ul>
      {past.length > 3 && (
        <details className="mt-3">
          <summary className="flex min-h-12 cursor-pointer items-center rounded-xl border border-[var(--line)] px-4 text-sm text-[var(--ink-soft)]">{past.length - 3} older {past.length - 3 === 1 ? "job" : "jobs"}</summary>
          <ul className="mt-3 space-y-3">{past.slice(3).map(card)}</ul>
        </details>
      )}

      <details className="mt-4 rounded-xl border border-dashed border-[var(--line-strong)] p-4">
        <summary className="cursor-pointer text-sm text-[var(--muted)]">Add a job or quote</summary>
        <JobForm customerId={cu.id} />
      </details>

      <details className="mt-8 rounded-xl border border-[var(--line)]" open={!cu.phone || !cu.address}>
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 font-semibold [&::-webkit-details-marker]:hidden">
          About {cu.name.split(" ")[0]}
          <span className="text-sm font-normal text-[var(--muted)]">{!cu.phone ? "No phone yet" : !cu.address ? "No address yet" : "Contact info and notes"}</span>
        </summary>
        <div className="border-t border-[var(--line)] p-4">
      <form action={saveCustomer} className="grid gap-3">
        <input type="hidden" name="id" value={cu.id} />
        <div><label className={label}>Name</label><input name="name" required defaultValue={cu.name} className={input} /></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className={label}>Phone</label><input name="phone" type="tel" defaultValue={cu.phone ?? ""} className={input} /></div>
          <div><label className={label}>Email</label><input name="email" type="email" defaultValue={cu.email ?? ""} className={input} /></div>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2"><label className={label}>Address</label><input name="address" defaultValue={cu.address ?? ""} className={input} /></div>
          <div><label className={label}>ZIP</label><input name="zip" defaultValue={cu.zip ?? ""} className={input} /></div>
        </div>
        <div><label className={label}>Where they found you</label><input name="lead_source" defaultValue={cu.lead_source ?? ""} className={input} /></div>
        <div><label className={label}>Property and preferences</label><textarea name="preferences" rows={2} defaultValue={cu.preferences ?? ""} className={input} placeholder="Colors, materials, gate code, dogs, anything to remember" /></div>
        <div><label className={label}>Future projects they mentioned</label><textarea name="future_projects" rows={2} defaultValue={cu.future_projects ?? ""} className={input} /></div>
        <div><label className={label}>Notes</label><textarea name="notes" rows={4} defaultValue={cu.notes ?? ""} className={input} /></div>
        <div className="grid items-end gap-3 sm:grid-cols-2">
          <div><label className={label}>Last annual check-in</label><input name="last_annual_checkin" type="date" defaultValue={cu.last_annual_checkin ?? ""} className={input} /></div>
          <label className="flex items-center gap-2 pb-2.5 text-sm"><input type="checkbox" name="left_review" defaultChecked={cu.left_review} /> Left a review</label>
          <label className="flex items-center gap-2 pb-2.5 text-sm"><input type="checkbox" name="no_texts" defaultChecked={cu.no_texts ?? false} /> Don&apos;t text them (they asked us to stop)</label>
        </div>
        <button className="rounded-lg bg-[var(--clay)] px-5 py-3 font-medium text-white">Save</button>
      </form>
        </div>
      </details>
      <ConfirmDelete
        label={`Delete ${cu.name}`}
        warning={`Delete ${cu.name} and all ${jobs.length} of their job${jobs.length === 1 ? "" : "s"}, crew lines and photos? This can't be undone.`}
        onDelete={deleteClient.bind(null, cu.id)}
        redirectTo="/admin/clients"
      />
    </main>
  );
}

function JobForm({ customerId, job }: { customerId: string; job?: Job }) {
  return (
    <form action={saveJob} className="mt-3 grid gap-3">
      <input type="hidden" name="customer_id" value={customerId} />
      {job && <input type="hidden" name="id" value={job.id} />}
      <div className="grid gap-3 sm:grid-cols-3">
        <div><label className={label}>Status</label>
          <select name="status" defaultValue={job?.status ?? "Quoted"} className={input}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></div>
        <div><label className={label}>Job date</label><input name="job_date" type="date" defaultValue={job?.job_date ?? ""} className={input} /></div>
        <div><label className={label}>Price ($)</label><input name="price" type="number" step="0.01" min="0" defaultValue={job?.price ?? ""} className={input} /></div>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div><label className={label}>Material</label><input name="material" defaultValue={job?.material ?? ""} className={input} placeholder="Mulch, Rock, Other" /></div>
        <div className="sm:col-span-2"><label className={label}>What was done</label><input name="detail" defaultValue={job?.detail ?? ""} className={input} placeholder="3 yd salt and pepper river rock + fabric" /></div>
      </div>
      <div className="grid items-end gap-3 sm:grid-cols-3">
        <div><label className={label}>Qty</label><input name="qty" type="number" step="0.01" min="0" defaultValue={job?.qty ?? ""} className={input} /></div>
        <div><label className={label}>Paid with</label>
          <select name="payment_method" defaultValue={job?.payment_method ?? ""} className={input}>{METHODS.map((m) => <option key={m} value={m}>{m || "—"}</option>)}</select></div>
        <label className="flex items-center gap-2 pb-2.5 text-sm"><input type="checkbox" name="paid" defaultChecked={job?.paid ?? false} /> Paid</label>
      </div>
      <details className="rounded-lg border border-[var(--line)] p-3" open={job?.material_cost != null || job?.other_cost != null || !!job?.scheduled_at}>
      <summary className="cursor-pointer text-sm text-[var(--muted)]">Costs and schedule</summary>
      <div className="mt-3 grid gap-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <div><label className={label}>Material cost ($)</label><input name="material_cost" type="number" step="0.01" min="0" defaultValue={job?.material_cost ?? ""} className={input} /></div>
        <div><label className={label}>Labor hours</label><input name="labor_hours" type="number" step="0.25" min="0" defaultValue={job?.labor_hours ?? ""} className={input} placeholder="crew total" /></div>
        <div><label className={label}>Other cost ($)</label><input name="other_cost" type="number" step="0.01" min="0" defaultValue={job?.other_cost ?? ""} className={input} placeholder="fuel, dump" /></div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label className={label}>On the schedule</label><input name="scheduled_at" type="datetime-local" defaultValue={job?.scheduled_at?.slice(0, 16) ?? ""} className={input} /></div>
        <div><label className={label}>Type</label>
          <select name="appointment_type" defaultValue={job?.appointment_type ?? "job"} className={input}><option value="estimate">Estimate visit</option><option value="job">Job</option></select></div>
      </div>
      </div>
      </details>
      <div><label className={label}>Notes</label><textarea name="notes" rows={3} defaultValue={job?.notes ?? ""} className={input} /></div>
      <button className="rounded-lg bg-[var(--clay)] px-5 py-3 font-medium text-white">{job ? "Save job" : "Add job"}</button>
    </form>
  );
}

function Crew({ job, customerId, lines, workers }: { job: Job; customerId: string; lines: Labor[]; workers: string[] }) {
  const total = lines.reduce((t, l) => t + Number(l.hours) * Number(l.rate), 0);
  const listId = `workers-${job.id}`;
  return (
    <details className="mt-3" open={lines.some((l) => !l.worker.trim())}>
      <summary className="cursor-pointer text-sm text-[var(--clay)]">
        Crew{lines.length > 0 ? ` · ${money(total)}` : ""}
      </summary>
      <datalist id={listId}>{workers.map((w) => <option key={w} value={w} />)}</datalist>
      <ul className="mt-3 space-y-2">
        {lines.map((l) => (
          <li key={l.id} className="flex items-center gap-2">
            <form action={saveLabor} className="flex flex-1 items-center gap-2">
              <input type="hidden" name="id" value={l.id} />
              <input type="hidden" name="customer_id" value={customerId} />
              <input name="worker" list={listId} defaultValue={l.worker} placeholder="Name" className={input} />
              <input name="hours" type="number" step="0.25" min="0" defaultValue={l.hours} aria-label="Hours" className={input + " !w-20"} />
              <input name="rate" type="number" step="0.5" min="0" defaultValue={l.rate} aria-label="Rate per hour" className={input + " !w-20"} />
              <button className="shrink-0 rounded-lg border border-[var(--ink)] px-3 py-2 text-sm">Save</button>
            </form>
            <form action={deleteLabor}>
              <input type="hidden" name="id" value={l.id} />
              <input type="hidden" name="customer_id" value={customerId} />
              <button aria-label="Remove" className="px-2 py-2 text-sm text-[var(--muted)]">✕</button>
            </form>
          </li>
        ))}
      </ul>
      {lines.length > 0 && <p className="mt-1 text-xs text-[var(--muted)]">Name, hours, then $ per hour.</p>}
      <form action={addLabor} className="mt-3">
        <input type="hidden" name="job_id" value={job.id} />
        <input type="hidden" name="customer_id" value={customerId} />
        <input type="hidden" name="rate" value="20" />
        <input type="hidden" name="hours" value="0" />
        <button className="rounded-lg border border-dashed border-[var(--line-strong)] px-4 py-2 text-sm text-[var(--muted)]">+ Add a crew line</button>
      </form>
    </details>
  );
}


function quoteBody(cu: Customer, j: Job): string {
  return [
    greeting(cu.name),
    "",
    `Thanks for reaching out to Preston Hollow Mulchachos. Your quote is ready to open below${j.price != null ? ` (total ${money(j.price)})` : ""}.`,
    "",
    `If you'd like to move forward, just reply to this email or text me and I'll get you on the schedule.`,
    "",
    `Harrison`,
    `Preston Hollow Mulchachos`,
    `214-708-7503`,
  ].join("\n");
}
