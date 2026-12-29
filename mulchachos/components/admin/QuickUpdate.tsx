"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { applyUpdate, type QuickResult } from "@/app/admin/quick-actions";

export default function QuickUpdate({ open, initial, heard, onClose }: { open: boolean; initial: string; heard: boolean; onClose: () => void }) {
  const router = useRouter();
  const box = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<QuickResult[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setText(initial);
    setResults(null);
    setError("");
    const t = setTimeout(() => box.current?.focus(), 80);
    return () => clearTimeout(t);
  }, [open, initial]);

  if (!open) return null;

  async function apply() {
    if (busy || text.trim().length < 3) return;
    setBusy(true);
    setError("");
    const res = await applyUpdate(text);
    setBusy(false);
    if (res.error) return setError(res.error);
    setResults(res.results);
    setText("");
    router.refresh();
  }

  return (
    <>
      <button aria-label="Close" onClick={onClose} className="fixed inset-0 z-[60] bg-black/70" />
      <div className="fixed inset-x-0 bottom-0 z-[70] mx-auto max-h-[85vh] max-w-xl overflow-y-auto rounded-t-2xl border border-[var(--line)] bg-[var(--bar)] p-5 shadow-2xl md:bottom-6 md:rounded-2xl">
        <div className="flex items-center justify-between">
          <h2 className="font-[family-name:var(--font-display)] text-lg font-extrabold">Quick update</h2>
          <button onClick={onClose} className="text-sm text-[var(--muted)]">Close</button>
        </div>

        {results ? (
          <>
            <ul className="mt-4 space-y-2">
              {results.map((r, i) => (
                <li key={i} className={"flex gap-2 text-sm " + (r.ok ? "text-[var(--ink)]" : "text-[var(--amber)]")}>
                  <span>{r.ok ? "✓" : "?"}</span>
                  <span>{r.text}</span>
                </li>
              ))}
            </ul>
            <div className="mt-5 flex gap-3">
              <button onClick={() => { setResults(null); setTimeout(() => box.current?.focus(), 50); }} className="rounded-lg border border-[var(--line-strong)] px-4 py-3 text-sm">Add another</button>
              <button onClick={onClose} className="rounded-lg bg-[var(--clay)] px-5 py-3 text-sm font-medium text-white">Done</button>
            </div>
          </>
        ) : (
          <>
            <p className="mt-1 text-xs text-[var(--muted)]">
              {heard ? "Here's what I heard. Fix anything, then apply." : "Type it, or tap the mic on your keyboard to talk."}
            </p>
            <textarea
              ref={box}
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={5}
              placeholder="Jackie paid the $960 by Venmo. Jaylon worked 4 hours on Will's job. Margaret wants a quote redone in March."
              className="mt-3 w-full rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3 py-3 text-base focus:border-[var(--clay)] focus:outline-none"
            />
            {error && <p className="mt-2 text-sm text-[var(--danger)]">{error}</p>}
            <button onClick={apply} disabled={busy || text.trim().length < 3} className="mt-3 w-full rounded-lg bg-[var(--clay)] px-5 py-3.5 font-medium text-white disabled:opacity-50">
              {busy ? "Updating the tracker…" : "Apply to the tracker"}
            </button>
          </>
        )}
      </div>
    </>
  );
}
