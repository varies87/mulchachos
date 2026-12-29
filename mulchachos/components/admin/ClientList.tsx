"use client";

import Link from "next/link";
import { useDeferredValue, useState } from "react";
import { money } from "@/lib/tracker";

export interface ClientRow {
  id: string; name: string; phone: string | null; address: string | null; email: string | null;
  spent: number; done: number; unpaid: number; last: string; reviewed: boolean;
  open: { id: string; status: string; price: number | null }[];
}

const PAGE = 40;
const MONO = "font-[family-name:var(--font-mono)]";
const digits = (s: string) => s.replace(/\D/g, "");

export default function ClientList({ rows }: { rows: ClientRow[] }) {
  const [q, setQ] = useState("");
  const [shown, setShown] = useState(PAGE);
  const term = useDeferredValue(q.trim().toLowerCase());
  const num = digits(term);
  const hits = term
    ? rows.filter((r) =>
        [r.name, r.address, r.email].some((v) => v?.toLowerCase().includes(term)) ||
        (num.length >= 3 && digits(r.phone ?? "").includes(num)))
    : rows;

  return (
    <>
      <input
        type="search"
        value={q}
        onChange={(e) => { setQ(e.target.value); setShown(PAGE); }}
        placeholder="Search name, street or phone"
        aria-label="Search clients"
        className="mt-5 w-full rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3 py-3 text-base focus:border-[var(--clay)] focus:outline-none"
      />
      {term && <p className="mt-2 text-sm text-[var(--muted)]">{hits.length} found</p>}
      <ul className="mt-4 space-y-3">
        {hits.slice(0, shown).map((r) => (
          <li key={r.id}>
            <Link href={`/admin/clients/${r.id}`} prefetch={false} className="block rounded-xl border border-[var(--line)] p-4 transition-colors hover:border-[var(--clay)]">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-lg font-semibold">{r.name}</h2>
                <span className={MONO + " tnum text-sm font-semibold"}>{r.done > 0 ? money(r.spent) : ""}</span>
              </div>
              <p className="mt-0.5 text-sm text-[var(--muted)]">{[r.address, r.phone].filter(Boolean).join(" · ") || "No contact info yet"}</p>
              <div className="mt-2 flex flex-wrap gap-2 text-xs">
                {r.done > 0 && (
                  <Chip>
                    {r.done} {r.done === 1 ? "job" : "jobs"} done
                    {r.last ? `, last ${new Date(r.last + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}` : ""}
                  </Chip>
                )}
                {r.open.map((o) => <Chip key={o.id} tone="clay">{o.status}{o.price ? ` ${money(o.price)}` : ""}</Chip>)}
                {r.unpaid > 0 && <Chip tone="clay">Unpaid {money(r.unpaid)}</Chip>}
                {r.reviewed && <Chip tone="green">Left a review</Chip>}
              </div>
            </Link>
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
