"use client";

export default function PrintButton() {
  return <button type="button" onClick={() => window.print()} className="rounded-full border border-[var(--line-strong)] px-5 py-3 text-sm font-medium print:hidden">Save or print</button>;
}
