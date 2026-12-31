import { getCustomers, getJobs, getSb } from "@/lib/admin-data";
import RequestStatus from "@/components/admin/RequestStatus";
import MarkHandled from "@/components/admin/MarkHandled";
import Link from "next/link";
import AskClaude from "@/components/admin/AskClaude";
import ReplyButtons from "@/components/admin/ReplyButtons";
import { dallasTime, findCustomer, history } from "@/lib/people";
import { requestStage } from "@/lib/request-stage";
import { greeting, mapsHref, smsHref } from "@/lib/tracker";
import { addRequestToTracker } from "@/app/admin/tracker-actions";

export const dynamic = "force-dynamic";

interface EstimateRequest {
  id: string;
  name: string;
  contact: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  zip: string | null;
  material_name: string | null;
  square_feet: number | null;
  depth_inches: number | null;
  weed_fabric: boolean;
  limited_access: boolean;
  edging: boolean;
  site_visit: boolean;
  estimated_total: number | null;
  final_total: number | null;
  source: string | null;
  quote_note: string | null;
  preferred_time: string | null;
  notes: string | null;
  photo_paths: string[];
  status: string;
  created_at: string;
}

const MONO = "font-[family-name:var(--font-mono)]";
const money = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

export default async function RequestsPage() {
  const sb = await getSb();
  const [customers, jobs, { data }, { data: msgs }, { data: linked }] = await Promise.all([
    getCustomers(),
    getJobs(),
    sb.from("estimate_requests").select("*").order("created_at", { ascending: false }),
    sb.from("inquiries").select("*").eq("handled", false).order("created_at", { ascending: false }),
    // Requests that already have a job in the tracker.
    sb.from("crm_jobs").select("request_id,customer_id").not("request_id", "is", null),
  ]);

  const all = (data ?? []) as EstimateRequest[];
  // Open ones first, newest at the top. Closed ones sit in a fold at the bottom.
  const stage = new Map(all.map((r) => [r.id, requestStage(r, customers, jobs)]));
  const over = (r: EstimateRequest) => r.status === "closed" || !!stage.get(r.id)?.done;
  const rows = all.filter((r) => !over(r)).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const closed = all.filter(over);
  const open = rows;

  const messages = (msgs ?? []) as { id: string; name: string; contact: string; message: string; quote_note: string | null; handled: boolean; created_at: string }[];

  const inTracker = new Map((linked ?? []).map((l) => [l.request_id as string, l.customer_id as string]));

  // Sign photo URLs so the owner can view them without a public bucket.
  const allPaths = all.flatMap((r) => r.photo_paths ?? []);
  const signed = new Map<string, string>();
  if (allPaths.length > 0) {
    const { data: urls } = await sb.storage
      .from("estimate-photos")
      .createSignedUrls(allPaths, 60 * 60);
    (urls ?? []).forEach((u) => {
      if (u.signedUrl && u.path) signed.set(u.path, u.signedUrl);
    });
  }

  const card = (r: EstimateRequest) => (
          <article key={r.id} className={"rounded-xl border p-5 " + (over(r) ? "border-[var(--line)] opacity-60" : r.status === "new" && !stage.get(r.id) ? "border-[var(--line)] border-l-4 border-l-[var(--amber)]" : "border-[var(--line)]")}>
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <h2 className="text-lg font-semibold">
                {r.name}
                {r.source && r.source !== "website" && (
                  <span className="ml-2 rounded-full bg-[var(--paper-deep)] px-2 py-0.5 text-xs font-normal text-[var(--clay)]">
                    {r.source}
                  </span>
                )}
              </h2>
              <span className={MONO + " text-xs text-[var(--muted)]"}>
                {dallasTime(r.created_at)}
              </span>
            </div>

            {(() => {
              const past = findCustomer(customers, r.phone, r.email);
              const h = past && history(past.id, jobs);
              return h ? (
                <Link href={`/admin/clients/${past.id}`} className="mt-1 inline-block rounded-full bg-[var(--success-bg)] px-3 py-1 text-xs font-medium text-[var(--success)]">
                  Past customer: {past.name}, {h.jobs} {h.jobs === 1 ? "job" : "jobs"}, {money(h.spent)}
                </Link>
              ) : null;
            })()}

            <p className={MONO + " mt-1 text-sm"}>
              {r.phone && (
                <a href={`tel:${r.phone}`} className="text-[var(--clay)]">{r.phone}</a>
              )}
              {r.email && (
                <>
                  {r.phone ? <span className="text-[var(--muted)]"> · </span> : null}
                  <a href={`mailto:${r.email}`} className="text-[var(--clay)]">{r.email}</a>
                </>
              )}
              {!r.phone && !r.email && r.contact ? (
                <span className="text-[var(--clay)]">{r.contact}</span>
              ) : null}
            </p>

            {r.address && (
              <p className="mt-1 text-sm text-[var(--ink-soft)]">
                {r.address}{r.zip ? ` · ${r.zip}` : ""}
              </p>
            )}

            <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-[var(--ink-soft)]">
              {r.material_name && <span>{r.material_name}</span>}
              {r.square_feet ? <span className={MONO}>{r.square_feet.toLocaleString()} sq ft</span> : null}
              {r.depth_inches ? <span className={MONO}>{r.depth_inches}&quot; deep</span> : null}
              {r.estimated_total ? <span className={MONO}>est. {money(r.estimated_total)}</span> : null}
              {r.weed_fabric && <span>+ fabric</span>}
              {r.limited_access && <span>+ limited access</span>}
              {r.edging && <span>+ edging</span>}
              {r.site_visit && <span className="font-medium text-[var(--clay)]">On-site estimate requested</span>}
            </div>

            {r.preferred_time && (
              <p className="mt-2 text-sm">
                <span className="text-[var(--muted)]">Timing:</span> {r.preferred_time}
              </p>
            )}

            {r.notes && <p className="mt-3 whitespace-pre-wrap">{r.notes}</p>}

            {r.photo_paths?.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-3">
                {r.photo_paths.map((p) => {
                  const url = signed.get(p);
                  return url ? (
                    <a key={p} href={url} target="_blank" rel="noreferrer" className="block h-24 w-24 overflow-hidden rounded-lg border border-[var(--line)]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={url} alt="Customer photo" loading="lazy" className="h-full w-full object-cover" />
                    </a>
                  ) : (
                    <span key={p} className="flex h-24 w-24 items-center justify-center rounded-lg border border-[var(--line)] text-xs text-[var(--muted)]">
                      photo
                    </span>
                  );
                })}
              </div>
            )}

            {!over(r) && r.phone && (
              <ReplyButtons id={r.id} status={r.status} phone={r.phone} sms={smsHref(r.phone, replyDraft(r)) ?? "#"} map={mapsHref(r.address)} />
            )}
            {!over(r) && <AskClaude id={r.id} />}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--line)] pt-4">
              {inTracker.get(r.id) ? (
                <Link href={`/admin/clients/${inTracker.get(r.id)}`} className="text-sm text-[var(--success)]">In the tracker →</Link>
              ) : (
                <form action={addRequestToTracker.bind(null, r.id)}>
                  <button className="rounded-lg bg-[var(--clay)] px-4 py-2.5 text-sm font-medium text-white">Add to tracker and quote</button>
                </form>
              )}
              {stage.get(r.id) ? <span className="text-sm text-[var(--muted)]">Status <span className="font-medium text-[var(--ink)]">{stage.get(r.id)!.label}</span></span> : <RequestStatus id={r.id} status={r.status} />}
            </div>
          </article>
  );

  return (
    <main className="mx-auto max-w-3xl px-5 py-8">
      <h1 className="font-[family-name:var(--font-display)] text-3xl font-extrabold tracking-tight">Requests</h1>
      <p className="mt-1 text-sm text-[var(--muted)]">
        {open.length + messages.length === 0 ? "Nothing waiting on you." : `${open.length} ${open.length === 1 ? "request" : "requests"}${messages.length ? ` and ${messages.length} ${messages.length === 1 ? "message" : "messages"}` : ""}. Newest first.`}
      </p>

      {messages.length > 0 && (
        <section className="mt-6">
          <h2 className="font-[family-name:var(--font-display)] text-lg font-extrabold">Messages</h2>
          <div className="mt-3 space-y-3">
            {messages.map((m) => (
              <article key={m.id} className="rounded-xl border border-l-4 border-[var(--line)] border-l-[var(--amber)] p-5">
                <div className="flex flex-wrap items-baseline justify-between gap-3">
                  <h3 className="font-semibold">{m.name}</h3>
                  <span className={MONO + " text-xs text-[var(--muted)]"}>{dallasTime(m.created_at)}</span>
                </div>
                <p className={MONO + " mt-1 text-sm text-[var(--clay)]"}>{m.contact}</p>
                <p className="mt-3 whitespace-pre-wrap">{m.message}</p>
                {m.quote_note && <p className="mt-3 rounded-lg bg-[var(--paper-deep)] p-3 text-xs text-[var(--ink-soft)]">Their estimate: {m.quote_note}</p>}
                <div className="mt-4"><MarkHandled id={m.id} handled={m.handled} /></div>
              </article>
            ))}
          </div>
        </section>
      )}

      <div className="mt-6 space-y-4">
        {rows.length === 0 && (
          <p className="rounded-xl border border-dashed border-[var(--line-strong)] p-6 text-center text-[var(--muted)]">No open requests</p>
        )}

        {rows.map(card)}
      </div>

      {closed.length > 0 && (
        <details className="mt-8">
          <summary className="cursor-pointer text-sm text-[var(--muted)]">Closed ({closed.length})</summary>
          <div className="mt-4 space-y-4">{closed.map(card)}</div>
        </details>
      )}
    </main>
  );
}

/** A first reply that only asks for what's missing. */
function replyDraft(r: EstimateRequest): string {
  const about = r.material_name ? ` about ${r.material_name.toLowerCase()}` : "";
  const need = [r.photo_paths?.length ? "" : "a few photos of the area", r.address ? "" : "your address"].filter(Boolean).join(" and ");
  const ask = need ? `Could you send me ${need}? Then I can get you a price.` : "I'm looking at your photos now and will get you a price shortly.";
  return `${greeting(r.name === "No name given" ? "Unknown" : r.name)} this is Harrison with the Mulchachos. Thanks for reaching out${about}. ${ask}`;
}
