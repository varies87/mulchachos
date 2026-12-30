"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { addTodo, setTodoDone } from "@/app/admin/todo-actions";
import { dayLabel, timeLabel, type Todo } from "@/lib/tracker";

const SHOW = 6;

/** A red mark in the corner of every page while anything is left. It opens the checklist: tap a line to cross it off, tap it again to put it back. */
export default function Todos({ list, today }: { list: Todo[]; today: string }) {
  const router = useRouter();
  const [what, setWhat] = useState("");
  const [due, setDue] = useState("");
  const [flip, setFlip] = useState<Record<string, boolean>>({}); // shown right away, before the save lands
  const [all, setAll] = useState(false);
  const [err, setErr] = useState("");
  const [adding, start] = useTransition();
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const last = useRef(path);
  useEffect(() => { if (last.current !== path) { last.current = path; setOpen(false); } }, [path]); // close after choosing a page
  // A reminder on his phone opens straight to the list.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("todo") !== "1") return;
    setOpen(true);
    window.history.replaceState(null, "", window.location.pathname);
  }, []);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open]);

  const done = (t: Todo) => flip[t.id] ?? !!t.done_at;
  // Lines keep their place when crossed off, so nothing jumps under his thumb.
  const rows = [...list].sort((a, b) => Number(!!a.done_at) - Number(!!b.done_at) || (a.due_on ?? "9999").localeCompare(b.due_on ?? "9999") || a.created_at.localeCompare(b.created_at));
  const left = rows.filter((t) => !done(t)).length;
  const seen = all ? rows : rows.slice(0, SHOW);

  async function tap(t: Todo) {
    const next = !done(t);
    setErr("");
    setFlip((f) => ({ ...f, [t.id]: next }));
    const ok = await setTodoDone(t.id, next).catch(() => false);
    if (!ok) { setFlip((f) => ({ ...f, [t.id]: !next })); setErr("That didn't save. Try again."); }
  }
  function add(e: React.FormEvent) {
    e.preventDefault();
    if (!what.trim() || adding) return;
    setErr("");
    start(async () => {
      const ok = await addTodo(what, due).catch(() => false);
      if (!ok) return setErr("That didn't save. Try again.");
      setWhat(""); setDue(""); router.refresh();
    });
  }

  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen(true)} aria-expanded={open} aria-label={left ? `To do, ${left} left` : "To do, nothing left"} className="absolute right-2.5 top-2.5 flex h-12 w-12 items-center justify-center">
        <span aria-hidden="true" className={"flex h-9 w-9 items-center justify-center rounded-full text-xl font-extrabold leading-none " + (left ? "bg-[#D92D20] text-white shadow-lg" : "border border-[var(--line-strong)] bg-[var(--bar)] text-[var(--muted)]")}>
          {left ? "!" : <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 13l4 4L19 7" /></svg>}
        </span>
      </button>
      {open && <>
      <button type="button" aria-label="Close" onClick={() => setOpen(false)} className="fixed inset-0 z-[60] bg-black/70" />
      <section role="dialog" aria-label="To do" className="fixed inset-x-3 top-[calc(0.75rem+env(safe-area-inset-top))] z-[70] mx-auto max-h-[80vh] max-w-md overflow-y-auto rounded-2xl border border-[var(--line)] bg-[var(--bar)] p-4 shadow-2xl md:left-auto md:right-5 md:mx-0 md:w-[26rem]">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg">To do{rows.length > 0 && <span className="ml-2.5 text-sm font-normal text-[var(--muted)]">{left === 0 ? "All done" : `${left} left`}</span>}</h2>
        <button type="button" onClick={() => setOpen(false)} className="-my-2 min-h-11 px-1 text-sm text-[var(--muted)]">Close</button>
      </div>
      <div className="mt-3 overflow-hidden rounded-xl border border-[var(--line)]">
        <ul className="divide-y divide-[var(--line)]">
          {seen.map((t) => {
            const off = done(t);
            const late = !off && !!t.due_on && t.due_on < today;
            return (
              <li key={t.id} className="flex items-center">
                <button type="button" role="checkbox" aria-checked={off} onClick={() => tap(t)} className="flex min-h-12 min-w-0 flex-1 items-start gap-3 px-4 py-3 text-left">
                  <span aria-hidden="true" className={"mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 " + (off ? "border-[var(--success)] bg-[var(--success)] text-[var(--on-clay)]" : "border-[var(--line-strong)]")}>
                    {off && <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 13l4 4L19 7" /></svg>}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={off ? "text-[var(--muted)] line-through" : ""}>{t.what}</span>
                    {!off && t.due_on && <span className={"block text-sm " + (late ? "text-[var(--danger)]" : t.due_on === today ? "text-[var(--amber)]" : "text-[var(--muted)]")}>{late ? "Was due " : ""}{dayLabel(t.due_on, today)}{t.due_time && ` at ${timeLabel(`${t.due_on}T${t.due_time}`)}`}</span>}
                  </span>
                </button>
                {t.customer_id && !off && <Link href={`/admin/clients/${t.customer_id}`} className="flex min-h-12 max-w-[35%] shrink-0 items-center px-4 text-sm text-[var(--muted)] underline underline-offset-4"><span className="truncate">{t.customer?.split(/\s+/)[0]}</span></Link>}
              </li>
            );
          })}
        </ul>
        {rows.length > SHOW && <button type="button" onClick={() => setAll(!all)} className="min-h-11 w-full border-t border-[var(--line)] px-4 text-left text-sm text-[var(--muted)]">{all ? "Show fewer" : `Show ${rows.length - SHOW} more`}</button>}
        <form onSubmit={add} className={"p-2 " + (rows.length ? "border-t border-[var(--line)]" : "")}>
          <div className="flex gap-2">
            <input value={what} onChange={(e) => setWhat(e.target.value)} maxLength={300} aria-label="Something to do" placeholder="Add something to do" className="min-w-0 flex-1 rounded-lg bg-transparent px-2.5 py-2.5 text-base focus:outline-none" />
            {what.trim() && <button disabled={adding} className="rounded-lg bg-[var(--clay)] px-4 text-sm font-medium text-[var(--on-clay)] disabled:opacity-60">{adding ? "Adding" : "Add"}</button>}
          </div>
          {what.trim() && <label className="flex items-center gap-3 px-2.5 pb-1.5 text-sm text-[var(--muted)]">Remind me<input type="date" value={due} min={today} onChange={(e) => setDue(e.target.value)} className="rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3 py-2 text-base" /></label>}
        </form>
      </div>
      {err && <p role="alert" className="mt-2 text-sm text-[var(--danger)]">{err}</p>}
      </section>
      </>}
    </div>
  );
}
