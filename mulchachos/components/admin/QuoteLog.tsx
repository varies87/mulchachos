import Link from "next/link";
import { money } from "@/lib/tracker";
import { deleteQuoteLog } from "@/app/admin/tracker-actions";
import ConfirmDelete from "@/components/admin/ConfirmDelete";

export interface QuoteLogRow {
  id: string;
  customerId: string;
  name: string;
  total: number;
  via: "email" | "saved" | "text";
  sentTo: string | null;
  createdAt: string; // ISO
  url: string;
  acceptedAt?: string | null;
}

const VIA = { email: "Emailed", text: "Texted", saved: "Saved" } as const;
const when = (iso: string) =>
  new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Chicago" });

/** Quotes that were made, newest first. */
export default function QuoteLog({ rows, showName }: { rows: QuoteLogRow[]; showName?: boolean }) {
  if (!rows.length) return null;
  return (
    <section className="mt-8">
      <h2 className="text-lg font-extrabold" style={{ fontFamily: "var(--font-display)" }}>Quote log</h2>
      <div className="mt-3 space-y-2">
        {rows.map((r) => (
          <div key={r.id} className="rounded-xl border border-[var(--line)] p-3">
           <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">
                {showName ? <Link href={`/admin/clients/${r.customerId}`} className="hover:text-[var(--clay)]">{r.name}</Link> : money(r.total)}
                {showName && <span className="ml-2 font-normal text-[var(--ink-soft)]">{money(r.total)}</span>}
              </p>
              <p className="text-xs text-[var(--muted)]">
                {r.acceptedAt && <span className="font-medium text-[var(--success)]">Accepted {when(r.acceptedAt)} · </span>}{VIA[r.via]}{r.sentTo ? ` to ${r.sentTo}` : ""} · {when(r.createdAt)}
              </p>
            </div>
              <a href={r.url} target="_blank" rel="noopener" className="shrink-0 rounded-lg border border-[var(--line-strong)] px-3 py-2 text-sm text-[var(--clay)]">
                Open
              </a>
           </div>
           <ConfirmDelete
             label="Delete"
             warning="Delete this quote? The link you sent stops working, and this can't be undone. The job and customer stay."
             onDelete={deleteQuoteLog.bind(null, r.id, r.customerId)}
           />
          </div>
        ))}
      </div>
    </section>
  );
}
