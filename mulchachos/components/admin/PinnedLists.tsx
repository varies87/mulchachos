"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { parsePinned, readPinned, removeList, removePerson, subscribePinned } from "@/lib/pinned";

const X = () => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
);

/** Jarvis's lists, at the top of every page until they are X'd out. */
export default function PinnedLists({ bar }: { bar?: React.ReactNode }) {
  const path = usePathname();
  const raw = useSyncExternalStore(subscribePinned, readPinned, () => "");
  const lists = useMemo(() => parsePinned(raw), [raw]);
  const [open, setOpen] = useState(false);

  // On a phone, fold to one line when a page opens so the customer is visible.
  useEffect(() => { if (window.innerWidth < 768) setOpen(false); }, [path]);

  // A new list opens itself. One that was already here on load stays folded.
  const newest = lists[0]?.id ?? "";
  useEffect(() => { if (Date.now() - Number(newest) < 3000) setOpen(true); }, [newest]);

  if (lists.length === 0) return <div className="sticky top-0 z-20 h-0">{bar}</div>;
  const left = lists.reduce((n, l) => n + l.people.length, 0);

  return (
    <div className="sticky top-0 z-20">
    <section aria-label="Jarvis's lists" className="border-b border-[var(--line)] bg-[var(--bar)]">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex min-h-12 w-full items-center gap-3 px-5 text-left text-sm">
        <span className="min-w-0 flex-1 truncate font-semibold">{lists.length === 1 ? lists[0].title : `${lists.length} lists from Jarvis`}</span>
        <span className="shrink-0 text-[var(--muted)]">{left} left</span>
        <svg aria-hidden="true" viewBox="0 0 24 24" className={"h-4 w-4 shrink-0 transition-transform " + (open ? "rotate-180" : "")} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
      </button>

      {open && (
        <div className="max-h-[55vh] overflow-y-auto overscroll-contain px-5 pb-4">
          {lists.map((l) => (
            <div key={l.id} className="border-t border-[var(--line)] py-3">
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  {lists.length > 1 && <p className="text-sm font-semibold">{l.title}</p>}
                  <p className="whitespace-pre-line text-sm text-[var(--ink-soft)]">{l.answer}</p>
                  <p className="mt-1 text-xs text-[var(--muted)]">Asked {new Date(l.at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</p>
                </div>
                <button type="button" onClick={() => removeList(l.id)} className="min-h-11 shrink-0 px-1 text-sm text-[var(--muted)] underline underline-offset-4">Clear list</button>
              </div>
              <ul className="mt-2 divide-y divide-[var(--line)] rounded-xl border border-[var(--line)]">
                {l.people.map((p) => (
                  <li key={p.id} className="flex items-center gap-2 py-1.5 pl-4 pr-1">
                    <Link href={`/admin/clients/${p.id}`} className="flex min-h-11 min-w-0 flex-1 items-center text-sm font-medium"><span className="truncate">{p.name}</span></Link>
                    {p.phone && <a href={`tel:${p.phone}`} className="rounded-lg border border-[var(--line-strong)] px-3 py-2 text-sm">Call</a>}
                    {p.sms ? <a href={p.sms} className="rounded-lg bg-[var(--clay)] px-3 py-2 text-sm font-medium text-[var(--on-clay)]">Text</a> : <span className="text-xs text-[var(--muted)]">No phone</span>}
                    <button type="button" onClick={() => removePerson(l.id, p.id)} aria-label={`Remove ${p.name}`} className="flex h-11 w-11 shrink-0 items-center justify-center text-[var(--muted)] hover:text-[var(--ink)]"><X /></button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
    {!open && bar}
    </div>
  );
}
