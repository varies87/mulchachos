"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import QuickUpdate from "./QuickUpdate";

export interface NavCounts { requests: number; followups: number; unpaid: number }

interface Item { href: string; label: string; icon: string; badge?: keyof NavCounts }

// Most pressing first.
const MAIN: Item[] = [
  { href: "/admin/today", label: "Today", icon: "◉" },
  { href: "/admin/requests", label: "Requests", icon: "✉", badge: "requests" },
  { href: "/admin/followups", label: "Follow-ups", icon: "☏", badge: "followups" },
  { href: "/admin/spring", label: "Spring list", icon: "❀" },
  { href: "/admin/quotes", label: "Quotes", icon: "✎" },
  { href: "/admin/schedule", label: "Schedule", icon: "▦" },
  { href: "/admin/clients", label: "Clients", icon: "☺" },
  { href: "/admin/money", label: "Money", icon: "$", badge: "unpaid" },
  { href: "/admin/tools", label: "Tools", icon: "✦" },
];
const SITE: Item[] = [
  { href: "/admin", label: "Pricing", icon: "◇" },
  { href: "/admin/photos", label: "Photos", icon: "▣" },
  { href: "/admin/testimonials", label: "Reviews", icon: "★" },
];

function active(path: string, href: string) {
  return href === "/admin" ? path === "/admin" : path === href || path.startsWith(href + "/");
}

function Badge({ n, hot }: { n: number; hot?: boolean }) {
  if (n <= 0) return null;
  return (
    <span className={"ml-auto rounded-full px-2 py-0.5 text-[11px] font-semibold " + (hot ? "bg-[var(--danger)] text-white" : "bg-[var(--paper-deep)] text-[var(--ink-soft)]")}>
      {n}
    </span>
  );
}

export default function AdminNav({ counts, signOut }: { counts: NavCounts; signOut: () => Promise<void> }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]); // close after choosing a page
  const attention = counts.requests + counts.followups;

  // Tap the circle for the menu. Hold it to talk. Hold 2.5 seconds, then let go, to type.
  const [quick, setQuick] = useState({ open: false, text: "", heard: false });
  const [phase, setPhase] = useState<"idle" | "listening" | "type">("idle");
  const [live, setLive] = useState("");
  const phaseRef = useRef<"idle" | "listening" | "type">("idle");
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const rec = useRef<{ stop: () => void } | null>(null);
  const said = useRef("");
  const speechOk = useRef(false);
  const pressed = useRef(false);

  const setPh = (p: "idle" | "listening" | "type") => { phaseRef.current = p; setPhase(p); };
  const clearTimers = () => { timers.current.forEach(clearTimeout); timers.current = []; };

  function startSpeech() {
    said.current = "";
    setLive("");
    speechOk.current = false;
    try {
      const w = window as unknown as Record<string, unknown>;
      const SR = (w.SpeechRecognition || w.webkitSpeechRecognition) as (new () => {
        lang: string; continuous: boolean; interimResults: boolean; start: () => void; stop: () => void;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onerror: (() => void) | null;
      }) | undefined;
      if (!SR) return;
      const r = new SR();
      r.lang = "en-US";
      r.continuous = true;
      r.interimResults = true;
      r.onresult = (e) => {
        let t = "";
        for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript;
        said.current = t;
        setLive(t);
      };
      r.onerror = () => { speechOk.current = false; };
      r.start();
      rec.current = r;
      speechOk.current = true;
    } catch {
      speechOk.current = false;
    }
  }
  function stopSpeech() {
    try { rec.current?.stop(); } catch { /* already stopped */ }
    rec.current = null;
  }

  function onDown(e: React.PointerEvent<HTMLButtonElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    pressed.current = true;
    clearTimers();
    timers.current.push(setTimeout(() => { setPh("listening"); startSpeech(); }, 350));
    timers.current.push(setTimeout(() => { setPh("type"); stopSpeech(); if (navigator.vibrate) navigator.vibrate(30); }, 2500));
  }
  function onUp(cancelled: boolean) {
    if (!pressed.current) return;
    pressed.current = false;
    clearTimers();
    const p = phaseRef.current;
    stopSpeech();
    setPh("idle");
    if (cancelled) return;
    if (p === "idle") setOpen((o) => !o);
    else if (p === "type") { setOpen(false); setQuick({ open: true, text: "", heard: false }); }
    else { const t = said.current.trim(); setOpen(false); setQuick({ open: true, text: t, heard: t !== "" }); }
  }

  const link = (it: Item) => {
    const on = active(path, it.href);
    return (
      <Link
        key={it.href}
        href={it.href}
        className={
          "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors " +
          (on ? "bg-[var(--clay)] font-semibold text-white" : "text-[var(--ink-soft)] hover:bg-[var(--paper-warm)] hover:text-[var(--ink)]")
        }
      >
        <span className="w-4 text-center text-[var(--muted)]" style={on ? { color: "white" } : undefined}>{it.icon}</span>
        {it.label}
        {it.badge && <Badge n={counts[it.badge]} hot={it.badge !== "unpaid"} />}
      </Link>
    );
  };

  return (
    <>
      {/* Desktop and tablet: sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-[var(--line)] bg-[#0e1120] p-4 md:flex">
        <div className="px-3 pb-5 pt-2">
          <p className="font-[family-name:var(--font-display)] text-xl font-extrabold tracking-tight">Mulchachos</p>
          <p className="font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-widest text-[var(--muted)]">Admin</p>
        </div>
        <nav className="flex flex-col gap-1">{MAIN.map(link)}</nav>
        <p className="mb-1 mt-6 px-3 text-[10px] uppercase tracking-widest text-[var(--muted)]">Website</p>
        <nav className="flex flex-col gap-1">{SITE.map(link)}</nav>
        <div className="mt-auto flex flex-col gap-1 border-t border-[var(--line)] pt-3 text-sm text-[var(--muted)]">
          <button onClick={() => setQuick({ open: true, text: "", heard: false })} className="rounded-lg bg-[var(--paper-warm)] px-3 py-2 text-left font-medium text-[var(--clay)]">Quick update</button>
          <Link href="/admin/password" className="rounded-lg px-3 py-2 hover:text-[var(--ink)]">Password</Link>
          <a href="/" className="rounded-lg px-3 py-2 hover:text-[var(--ink)]">View site</a>
          <form action={signOut}><button className="w-full rounded-lg px-3 py-2 text-left hover:text-[var(--ink)]">Sign out</button></form>
        </div>
      </aside>

      {/* Phone: slim title bar, and a circle at the bottom that opens the menu */}
      <header className="sticky top-0 z-30 border-b border-[var(--line)] bg-[#0e1120] px-5 py-3 md:hidden">
        <p className="font-[family-name:var(--font-display)] font-extrabold">Mulchachos</p>
      </header>

      {open && <button aria-label="Close menu" onClick={() => setOpen(false)} className="fixed inset-0 z-40 bg-black/60 md:hidden" />}
      {open && (
        <div className="fixed inset-x-3 bottom-24 z-50 max-h-[70vh] overflow-y-auto rounded-2xl border border-[var(--line)] bg-[#0e1120] p-3 shadow-2xl md:hidden">
          <nav className="flex flex-col gap-1">{MAIN.map(link)}</nav>
          <p className="mb-1 mt-4 px-3 text-[10px] uppercase tracking-widest text-[var(--muted)]">Website</p>
          <nav className="flex flex-col gap-1">{SITE.map(link)}</nav>
          <div className="mt-3 border-t border-[var(--line)] pt-2 text-sm text-[var(--muted)]">
            <Link href="/admin/password" className="block rounded-lg px-3 py-2.5">Password</Link>
            <a href="/" className="block rounded-lg px-3 py-2.5">View site</a>
            <form action={signOut}><button className="w-full rounded-lg px-3 py-2.5 text-left">Sign out</button></form>
          </div>
        </div>
      )}
      {phase !== "idle" && (
        <div className="fixed inset-x-6 bottom-28 z-50 mx-auto max-w-sm rounded-2xl border border-[var(--clay)] bg-[#0e1120] p-4 text-center shadow-2xl md:hidden">
          {phase === "listening" ? (
            <>
              <p className="text-sm font-medium text-[var(--clay)]">{speechOk.current ? "Listening… let go when you're done" : "Let go to open the box"}</p>
              {live && <p className="mt-2 text-sm text-[var(--ink-soft)]">{live.slice(-140)}</p>}
              <p className="mt-2 text-xs text-[var(--muted)]">Keep holding to type instead</p>
            </>
          ) : (
            <p className="text-sm font-medium text-[var(--clay)]">Let go to type an update</p>
          )}
        </div>
      )}
      <button
        onPointerDown={onDown}
        onPointerUp={() => onUp(false)}
        onPointerCancel={() => onUp(true)}
        onContextMenu={(e) => e.preventDefault()}
        onSelect={(e) => e.preventDefault()}
        onDragStart={(e) => e.preventDefault()}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpen((o) => !o); } }}
        aria-label={open ? "Close menu" : "Open menu. Hold to talk."}
        aria-expanded={open}
        className={"fixed bottom-6 left-1/2 z-50 flex h-14 w-14 -translate-x-1/2 touch-none select-none items-center justify-center rounded-full bg-[var(--clay)] text-white shadow-[0_8px_24px_rgba(91,140,255,0.45)] transition-transform md:hidden " + (phase === "idle" ? "active:scale-95" : "scale-110 ring-4 ring-[var(--clay)]/40")}
        style={{ marginBottom: "env(safe-area-inset-bottom)", WebkitTouchCallout: "none", WebkitUserSelect: "none", userSelect: "none", WebkitTapHighlightColor: "transparent" }}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" className="pointer-events-none h-6 w-6 select-none" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
          {phase !== "idle" ? <circle cx="12" cy="12" r="5" fill="currentColor" stroke="none" /> : open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
        </svg>
        {phase === "idle" && !open && attention > 0 && (
          <span className="absolute -right-1 -top-1 rounded-full bg-[var(--danger)] px-1.5 py-0.5 text-[11px] font-semibold">{attention}</span>
        )}
      </button>
      <QuickUpdate open={quick.open} initial={quick.text} heard={quick.heard} onClose={() => setQuick((q) => ({ ...q, open: false }))} />
    </>
  );
}
