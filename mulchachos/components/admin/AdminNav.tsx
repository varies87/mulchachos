"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

export interface NavCounts { requests: number; followups: number; unpaid: number }

interface Item { href: string; label: string; icon: string; badge?: keyof NavCounts }

// Most pressing first.
const MAIN: Item[] = [
  { href: "/admin/today", label: "Today", icon: "◉" },
  { href: "/admin/requests", label: "Requests", icon: "✉", badge: "requests" },
  { href: "/admin/followups", label: "Follow-ups", icon: "☏", badge: "followups" },
  { href: "/admin/schedule", label: "Schedule", icon: "▦" },
  { href: "/admin/clients", label: "Clients", icon: "☺" },
  { href: "/admin/money", label: "Money", icon: "$", badge: "unpaid" },
  { href: "/admin/tools", label: "Tools", icon: "✦" },
];
const SITE: Item[] = [
  { href: "/admin", label: "Pricing", icon: "◇" },
  { href: "/admin/photos", label: "Photos", icon: "▣" },
  { href: "/admin/testimonials", label: "Reviews", icon: "★" },
  { href: "/admin/inquiries", label: "Inquiries", icon: "?" },
  { href: "/admin/customers", label: "Customers", icon: "☰" },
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
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label={open ? "Close menu" : "Open menu"}
        aria-expanded={open}
        className="fixed bottom-6 left-1/2 z-50 flex h-14 w-14 -translate-x-1/2 items-center justify-center rounded-full bg-[var(--clay)] text-white shadow-[0_8px_24px_rgba(91,140,255,0.45)] transition-transform active:scale-95 md:hidden"
        style={{ marginBottom: "env(safe-area-inset-bottom)" }}
      >
        <span className="text-2xl leading-none">{open ? "✕" : "≡"}</span>
        {!open && attention > 0 && (
          <span className="absolute -right-1 -top-1 rounded-full bg-[var(--danger)] px-1.5 py-0.5 text-[11px] font-semibold">{attention}</span>
        )}
      </button>
    </>
  );
}
