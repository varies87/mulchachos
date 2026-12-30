"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { Answer } from "@/lib/ask";
import { pinAnswer } from "@/lib/pinned";
import { applyUpdate, type QuickResult } from "@/app/admin/quick-actions";

export default function QuickUpdate({ open, initial, heard, onClose }: { open: boolean; initial: string; heard: boolean; onClose: () => void }) {
  const router = useRouter();
  const box = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<QuickResult[] | null>(null);
  const [reply, setReply] = useState<Answer | null>(null);
  const [asked, setAsked] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setText(initial);
    setResults(null);
    setReply(null);
    setError("");
    const t = setTimeout(() => box.current?.focus(), 80);
    return () => clearTimeout(t);
  }, [open, initial]);

  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open, onClose]);

  if (!open) return null;

  async function apply() {
    if (busy || text.trim().length < 3) return;
    setBusy(true);
    setError("");
    const res = await applyUpdate(text);
    setBusy(false);
    if (res.error) return setError(res.error);
    if (res.reply) { setAsked(text.trim()); setReply(res.reply); pinAnswer(text.trim(), res.reply); setText(""); return; }
    setResults(res.results);
    setText("");
    router.refresh();
  }

  return (
    <>
      <button aria-label="Close" onClick={onClose} className="fixed inset-0 z-[60] bg-black/70" />
      <div className="fixed inset-x-0 bottom-0 z-[70] mx-auto max-h-[85vh] max-w-xl overflow-y-auto rounded-t-2xl border border-[var(--line)] bg-[var(--bar)] p-5 shadow-2xl md:bottom-6 md:rounded-2xl">
        <div className="flex items-center justify-between">
          <h2 className="font-[family-name:var(--font-display)] text-lg font-extrabold">Jarvis</h2>
          <button onClick={onClose} className="text-sm text-[var(--muted)]">Close</button>
        </div>

        {reply ? (
          <>
            <p className="mt-4 text-sm text-[var(--muted)]">{asked}</p>
            <p aria-live="polite" className="mt-2 whitespace-pre-line text-base leading-relaxed">{reply.answer}</p>
            {reply.people.length > 0 && (
              <ul className="mt-4 divide-y divide-[var(--line)] rounded-xl border border-[var(--line)]">
                {reply.people.map((p) => (
                  <li key={p.id} className="flex items-center gap-2 px-4 py-2.5">
                    <Link href={`/admin/clients/${p.id}`} onClick={onClose} className="min-w-0 flex-1 truncate py-1.5 text-sm font-medium">{p.name}</Link>
                    {p.phone && <a href={`tel:${p.phone}`} className="rounded-lg border border-[var(--line-strong)] px-3 py-2 text-sm">Call</a>}
                    {p.sms ? <a href={p.sms} className="rounded-lg bg-[var(--clay)] px-3 py-2 text-sm font-medium text-[var(--on-clay)]">Text</a> : <span className="text-xs text-[var(--muted)]">No phone</span>}
                  </li>
                ))}
              </ul>
            )}
            {reply.people.length > 0 && <p className="mt-3 text-xs text-[var(--muted)]">This list stays at the top of every page until you X it out.</p>}
            <div className="mt-5 flex gap-3">
              <button onClick={() => { setReply(null); setTimeout(() => box.current?.focus(), 50); }} className="rounded-lg border border-[var(--line-strong)] px-4 py-3 text-sm">Ask another</button>
              <button onClick={onClose} className="rounded-lg bg-[var(--clay)] px-5 py-3 text-sm font-medium text-[var(--on-clay)]">Done</button>
            </div>
          </>
        ) : results ? (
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
              {heard ? "Here's what I heard. Fix anything, then tap Go." : "Ask a question, or tell me what happened."}
            </p>
            <textarea
              ref={box}
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={5}
              onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); apply(); } }}
              placeholder={"Ask: who should I text today?\nOr tell me: Jackie paid the $960 by Venmo."}
              className="mt-3 w-full rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3 py-3 text-base focus:border-[var(--clay)] focus:outline-none"
            />
            {error && <p className="mt-2 text-sm text-[var(--danger)]">{error}</p>}
            <button onClick={apply} disabled={busy || text.trim().length < 3} className="mt-3 w-full rounded-lg bg-[var(--clay)] px-5 py-3.5 font-medium text-white disabled:opacity-50">
              {busy ? "Working on it…" : "Go"}
            </button>
          </>
        )}
      </div>
    </>
  );
}
