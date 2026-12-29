"use client";

import Link from "next/link";
import { completeFollowUp } from "@/app/admin/tracker-actions";
import { useDeferredValue, useState } from "react";
import { STAGES, type Relationship, type StageId } from "@/lib/lifecycle";
import { money, when } from "@/lib/tracker";

export interface ClientRow {
  id: string; name: string; phone: string | null; address: string | null; email: string | null;
  spent: number; done: number; unpaid: number; last: string; reviewed: boolean; winter: boolean;
  stage: StageId; next: Relationship["next"];
  open: { id: string; status: string; price: number | null }[];
}

export interface CheckIn {
  key: string; customerId: string; jobId: string; kind: string; label: string; days: number;
  name: string; phone: string | null; message: string; sms: string | null; did: string; mentioned: string | null;
}

const PAGE = 40;
const digits = (s: string) => s.replace(/\D/g, "");

export default function ClientList({ rows, checkIns, startDue = false }: { rows: ClientRow[]; checkIns: CheckIn[]; startDue?: boolean }) {
  const [q, setQ] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [stage, setStage] = useState<StageId | "due" | null>(startDue ? "due" : null);
  const dueNow = checkIns.filter((x) => x.days <= 0).length; // same count as the badge on People
  const term = useDeferredValue(q.trim().toLowerCase());
  const num = digits(term);
  const hits = term
    ? rows.filter((r) =>
        [r.name, r.address, r.email].some((v) => v?.toLowerCase().includes(term)) ||
        (num.length >= 3 && digits(r.phone ?? "").includes(num)))
    : stage === "due" ? [] : stage ? rows.filter((r) => r.stage === stage) : rows;
  const picked = STAGES.find((x) => x.id === stage);

  return (
    <>
      <button type="button" aria-pressed={stage === "due"} onClick={() => { setStage(stage === "due" ? null : "due"); setQ(""); setShown(PAGE); }} className={"mt-5 flex min-h-14 w-full items-center justify-between rounded-xl px-4 text-left " + (stage === "due" ? "bg-[var(--ink)] text-[var(--paper)]" : "border border-[var(--line)]")}>
        <span className="flex items-center gap-3"><i className="h-2 w-2 rounded-full" style={{ background: dueNow ? "var(--amber)" : "var(--success)" }} />Check-ins due</span>
        <span className="text-xl font-bold">{dueNow}</span>
      </button>

      {/* The lifecycle, in order. A light means someone in that stage is due. */}
      <div className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-[var(--line)] !bg-[var(--line)] sm:grid-cols-4">
        {STAGES.map((x) => {
          const list = rows.filter((r) => r.stage === x.id);
          const due = list.some((r) => (r.next?.days ?? 1) <= 0);
          const on = stage === x.id;
          return (
            <button key={x.id} type="button" aria-pressed={on} onClick={() => { setStage(on ? null : x.id); setQ(""); setShown(PAGE); }} className={"flex min-h-16 items-center justify-between gap-2 px-4 py-3 text-left " + (on ? "bg-[var(--ink)] text-[var(--paper)]" : "bg-[var(--paper-warm)]")}>
              <span className="flex items-center gap-2 text-sm">
                {due && <i aria-label="Someone is due" className="h-2 w-2 shrink-0 rounded-full bg-[var(--amber)]" />}
                {x.name}
              </span>
              <span className={"text-xl font-bold " + (list.length === 0 && !on ? "text-[var(--muted)]" : "")}>{list.length}</span>
            </button>
          );
        })}
      </div>

      <input
        type="search"
        value={q}
        onChange={(e) => { setQ(e.target.value); setShown(PAGE); }}
        placeholder="Search name, street or phone"
        aria-label="Search people"
        className="mt-5 w-full rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3 py-3 text-base focus:border-[var(--clay)] focus:outline-none"
      />
      <p className="mt-3 text-sm text-[var(--muted)]">
        {term ? `${hits.length} found` : stage === "due" ? (dueNow ? "Text them, then tap Done." : checkIns.length ? "Nobody is due today. These come up this week." : "You're caught up. Nobody is due this week.") : picked ? `${picked.name}: ${picked.about.charAt(0).toLowerCase()}${picked.about.slice(1)}` : "Everyone, soonest to reach out to first"}
      </p>
      {stage === "due" && !term && (
        <ul className="mt-4 space-y-3">
          {checkIns.map((x) => (
            <li key={x.key} className="rounded-xl border border-[var(--line)] p-4">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-base font-semibold"><Link href={`/admin/clients/${x.customerId}`} prefetch={false}>{x.name}</Link></h2>
                <span className={"shrink-0 text-sm " + (x.days < 0 ? "text-[var(--danger)]" : "text-[var(--amber)]")}>{when(x.days).replace(/^Due /, "")}</span>
              </div>
              <p className="mt-0.5 line-clamp-2 text-sm text-[var(--muted)]">{[x.label, x.did].filter(Boolean).join(" · ")}</p>
              {x.mentioned && <p className="mt-1 text-sm">Mentioned: {x.mentioned}</p>}
              <p className="mt-3 rounded-lg bg-[var(--paper-deep)] p-3 text-sm leading-relaxed">{x.message}</p>
              <form action={completeFollowUp} className="mt-3 flex flex-wrap items-center gap-2">
                <input type="hidden" name="customer_id" value={x.customerId} />
                <input type="hidden" name="job_id" value={x.jobId} />
                <input type="hidden" name="kind" value={x.kind} />
                {x.sms ? <a href={x.sms} className="rounded-lg bg-[var(--clay)] px-5 py-2.5 text-sm font-medium text-[var(--on-clay)]">Text</a> : <span className="text-sm text-[var(--muted)]">No phone on file</span>}
                {x.phone && <a href={`tel:${x.phone}`} className="rounded-lg border border-[var(--line-strong)] px-4 py-2.5 text-sm">Call</a>}
                <button name="result" value="done" className="rounded-lg border border-[var(--line-strong)] px-4 py-2.5 text-sm">Done</button>
                <button name="result" value="skip" className="px-3 py-2.5 text-sm text-[var(--muted)]">Skip</button>
              </form>
            </li>
          ))}
        </ul>
      )}
      <ul className="mt-4 space-y-3">
        {hits.slice(0, shown).map((r) => (
          <li key={r.id} className="rounded-xl border border-[var(--line)] p-4">
            <Link href={`/admin/clients/${r.id}`} prefetch={false} className="block">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-base font-semibold">{r.name}</h2>
                <span className="text-sm font-semibold">{r.done > 0 ? money(r.spent) : ""}</span>
              </div>
              <p className="mt-0.5 text-sm text-[var(--muted)]">
                {[
                  picked && !term ? null : STAGES.find((x) => x.id === r.stage)!.name,
                  r.done > 0 ? `${r.done} ${r.done === 1 ? "job" : "jobs"}` : null,
                  r.last ? `last ${new Date(r.last + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" })}` : null,
                  r.winter ? "winter buyer" : null,
                  r.reviewed ? "left a review" : null,
                ].filter(Boolean).join(" · ") || "No jobs yet"}
              </p>
              {(r.unpaid > 0 || r.open.length > 0) && (
                <div className="mt-2 flex flex-wrap gap-2 text-xs">
                  {r.open.map((o) => <Chip key={o.id} tone="clay">{o.status}{o.price ? ` ${money(o.price)}` : ""}</Chip>)}
                  {r.unpaid > 0 && <Chip tone="clay">Unpaid {money(r.unpaid)}</Chip>}
                </div>
              )}
            </Link>
            {r.next && (
              <div className="mt-3 flex items-center justify-between gap-3 border-t border-[var(--line)] pt-3">
                <p className="text-sm">
                  {r.next.label}
                  {r.next.days != null && <span className={"ml-2 " + (r.next.days < 0 ? "text-[var(--danger)]" : r.next.days <= 7 ? "text-[var(--amber)]" : "text-[var(--muted)]")}>{when(r.next.days).replace(/^Due /, "")}</span>}
                </p>
                {r.next.sms && <a href={r.next.sms} className="shrink-0 rounded-lg border border-[var(--line-strong)] px-4 py-2 text-sm">Text</a>}
              </div>
            )}
          </li>
        ))}
      </ul>
      {hits.length > shown && (
        <button onClick={() => setShown((n) => n + PAGE)} className="mt-4 w-full rounded-lg border border-[var(--line-strong)] px-4 py-3 text-sm">
          Show more ({hits.length - shown} left)
        </button>
      )}
    </>
  );
}

function Chip({ children, tone }: { children: React.ReactNode; tone?: "clay" | "green" }) {
  const cls =
    tone === "clay" ? "bg-[var(--paper-deep)] text-[var(--clay-deep)]"
    : tone === "green" ? "bg-[var(--success-bg)] text-[var(--success)]"
    : "border border-[var(--line)] text-[var(--ink-soft)]";
  return <span className={"rounded-full px-2.5 py-1 " + cls}>{children}</span>;
}
