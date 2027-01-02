"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { Answer } from "@/lib/ask";
import { pinAnswer } from "@/lib/pinned";
import { markQuoteTexted } from "@/app/admin/quote-actions";
import { applyUpdate, type QuickResult, type Turn } from "@/app/admin/quick-actions";

export default function QuickUpdate({ open, initial, heard, onClose }: { open: boolean; initial: string; heard: boolean; onClose: () => void }) {
  const router = useRouter();
  const box = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<QuickResult[] | null>(null);
  const [reply, setReply] = useState<Answer | null>(null);
  const [asked, setAsked] = useState("");
  const [error, setError] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]); // this sitting, so "the second one" means something
  const again = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setText(initial);
    setResults(null);
    setReply(null);
    setTurns([]);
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

  async function apply(pick?: string) {
    const said = (pick ?? text).trim();
    if (busy || said.length < (turns.length ? 1 : 3)) return;
    setBusy(true);
    setError("");
    const res = await applyUpdate(said, turns).catch(() => null);
    setBusy(false);
    if (!res) return setError("No connection. Try again.");
    if (res.error) return setError(res.error);
    setTurns([...turns, { said, replied: [...res.results.map((r) => (r.note ? "Note: " : r.ok ? "Saved: " : "Asked: ") + r.text), res.reply?.answer].filter(Boolean).join(" ") }].slice(-4));
    setAsked(said);
    setResults(res.results);
    setReply(res.reply ?? null);
    if (res.reply) pinAnswer(said, res.reply);
    setText("");
    if (res.results.length) router.refresh();
  }

  return (
    <>
      <button aria-label="Close" onClick={onClose} className="fixed inset-0 z-[60] bg-black/70" />
      <div className="fixed inset-x-0 bottom-0 z-[70] mx-auto max-h-[85vh] max-w-xl overflow-y-auto rounded-t-2xl border border-[var(--line)] bg-[var(--bar)] p-5 shadow-2xl md:bottom-6 md:rounded-2xl">
        <div className="flex items-center justify-between">
          <h2 className="font-[family-name:var(--font-display)] text-lg font-extrabold">Jarvis</h2>
          <button onClick={onClose} className="text-sm text-[var(--muted)]">Close</button>
        </div>

        {results || reply ? (
          <>
            <p className="mt-4 text-sm text-[var(--muted)]">{asked}</p>
            {results && results.length > 0 && (
              <ul aria-live="polite" className="mt-3 space-y-2">
                {results.map((r, i) => (
                  <li key={i} className={"flex gap-2 text-sm " + (r.note ? "text-[var(--ink-soft)]" : r.ok ? "text-[var(--ink)]" : "text-[var(--amber)]")}>
                    <span aria-hidden="true">{r.note ? "!" : r.ok ? "✓" : "?"}</span>
                    <div className="min-w-0 flex-1">
                      <p>{r.text}</p>
                      {r.choices && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {r.choices.map((c) => <button key={c} type="button" disabled={busy} onClick={() => apply(c)} className="min-h-11 rounded-lg border border-[var(--line-strong)] px-4 py-2.5 font-medium text-[var(--ink)] disabled:opacity-50">{c}</button>)}
                        </div>
                      )}
                      {r.quote && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          <a href={r.quote.path} target="_blank" rel="noopener" className="rounded-lg border border-[var(--line-strong)] px-4 py-3 font-medium">See the quote</a>
                          {r.quote.sms && <a href={r.quote.sms} onClick={() => { void markQuoteTexted(r.quote!.id, r.quote!.customerId); }} className="rounded-lg bg-[var(--clay)] px-4 py-3 font-medium text-[var(--on-clay)]">Text it to {r.quote.first}</a>}
                          <Link href={`/admin/clients/${r.quote.customerId}`} onClick={onClose} className="px-2 py-3 underline underline-offset-4">Change or email it</Link>
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {reply && <p aria-live="polite" className="mt-3 whitespace-pre-line text-base leading-relaxed">{reply.answer}</p>}
            {reply && reply.people.length > 0 && (
              <>
                <ul className="mt-4 divide-y divide-[var(--line)] rounded-xl border border-[var(--line)]">
                  {reply.people.map((p) => (
                    <li key={p.id} className="flex items-center gap-2 px-4 py-2.5">
                      <Link href={`/admin/clients/${p.id}`} onClick={onClose} className="min-w-0 flex-1 truncate py-1.5 text-sm font-medium">{p.name}</Link>
                      {p.phone && <a href={`tel:${p.phone}`} className="rounded-lg border border-[var(--line-strong)] px-3 py-2 text-sm">Call</a>}
                      {p.sms ? <a href={p.sms} className="rounded-lg bg-[var(--clay)] px-3 py-2 text-sm font-medium text-[var(--on-clay)]">Text</a> : <span className="text-xs text-[var(--muted)]">No phone</span>}
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-xs text-[var(--muted)]">This list stays at the top of every page until you X it out.</p>
              </>
            )}
            {error && <p role="alert" className="mt-3 text-sm text-[var(--danger)]">{error}</p>}
            <form onSubmit={(e) => { e.preventDefault(); apply(); }} className="mt-5 flex gap-2">
              <input ref={again} value={text} onChange={(e) => setText(e.target.value)} aria-label="Reply to Jarvis" placeholder={results?.some((r) => !r.ok) ? "Answer him" : "Anything else?"} className="min-w-0 flex-1 rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3 py-3 text-base focus:border-[var(--clay)] focus:outline-none" />
              <button disabled={busy || !text.trim()} className="rounded-lg bg-[var(--clay)] px-5 text-sm font-medium text-[var(--on-clay)] disabled:opacity-50">{busy ? "…" : "Send"}</button>
            </form>
            <button onClick={onClose} className="mt-3 min-h-11 text-sm text-[var(--muted)] underline underline-offset-4">Done</button>
          </>
        ) : (
          <>
            <p className="mt-1 text-xs text-[var(--muted)]">
              {heard ? "Here's what I heard. Fix anything, then tap Go." : "Ask a question, tell me what happened, or have me make a quote."}
            </p>
            <textarea
              ref={box}
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={5}
              onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); apply(); } }}
              placeholder={"Ask: who should I text today?\nTell me: Brady is doing Arleen's estimate.\nQuote: make Arleen a quote for 55 bags of hardwood.\nOr: remind me Friday to order rock."}
              className="mt-3 w-full rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3 py-3 text-base focus:border-[var(--clay)] focus:outline-none"
            />
            {error && <p className="mt-2 text-sm text-[var(--danger)]">{error}</p>}
            <button onClick={() => apply()} disabled={busy || text.trim().length < 3} className="mt-3 w-full rounded-lg bg-[var(--clay)] px-5 py-3.5 font-medium text-white disabled:opacity-50">
              {busy ? "Working on it…" : "Go"}
            </button>
          </>
        )}
      </div>
    </>
  );
}
