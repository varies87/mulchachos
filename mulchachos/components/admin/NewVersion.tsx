"use client";

import { useEffect, useState } from "react";

const MINE = process.env.NEXT_PUBLIC_APP_VERSION ?? "";

/** An app left open keeps running the version it started with. This says so, on top of everything. */
export default function NewVersion() {
  const [behind, setBehind] = useState(false);
  useEffect(() => {
    if (!MINE) return;
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const r = await fetch(`/api/version?t=${Date.now()}`, { cache: "no-store" });
        const { v } = await r.json();
        if (typeof v === "string" && v && v !== MINE) setBehind(true);
      } catch { /* offline: try again later */ }
    };
    void check();
    const t = setInterval(check, 60_000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", check); window.removeEventListener("focus", check); };
  }, []);
  if (!behind) return null;
  return (
    <div role="status" className="fixed inset-x-0 top-0 z-[80] flex items-center justify-between gap-3 bg-[var(--clay)] px-5 pb-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] text-sm text-[var(--on-clay)]">
      <span className="font-medium">The app was updated.</span>
      <button onClick={() => window.location.reload()} className="min-h-11 rounded-lg bg-[var(--paper)] px-4 font-semibold text-[var(--ink)]">Refresh</button>
    </div>
  );
}
