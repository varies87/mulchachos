"use client";

import { useState } from "react";

const input =
  "w-full rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3 py-2.5 text-sm focus:border-[var(--clay)] focus:outline-none";
const label = "mb-1 block text-xs uppercase tracking-wider text-[var(--muted)]";
const MONO = "font-[family-name:var(--font-mono)]";

export default function ToolsPage() {
  const [sqft, setSqft] = useState("");
  const [depth, setDepth] = useState("3");
  const [price, setPrice] = useState("");
  const [cap, setCap] = useState("10");

  const yards = (Number(sqft) * Number(depth)) / 324;
  const ok = Number.isFinite(yards) && yards > 0;
  const loads = ok && Number(cap) > 0 ? Math.ceil(yards / Number(cap)) : 0;
  const cost = ok && Number(price) > 0 ? yards * Number(price) : 0;

  return (
    <main className="mx-auto max-w-2xl px-5 py-8">
      <h1 className="font-[family-name:var(--font-display)] text-3xl font-extrabold tracking-tight">Yard calculator</h1>
      <p className="mt-1 text-sm text-[var(--muted)]">Yards = square feet × depth in inches ÷ 324.</p>
      <div className="mt-5 grid grid-cols-2 gap-3">
        <div><label className={label}>Square feet</label><input inputMode="decimal" value={sqft} onChange={(e) => setSqft(e.target.value)} className={input} /></div>
        <div><label className={label}>Depth (in)</label><input inputMode="decimal" value={depth} onChange={(e) => setDepth(e.target.value)} className={input} /></div>
        <div><label className={label}>Price per yard ($)</label><input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} className={input} /></div>
        <div><label className={label}>Truck holds (yd)</label><input inputMode="decimal" value={cap} onChange={(e) => setCap(e.target.value)} className={input} /></div>
      </div>
      {ok && (
        <div className="mt-6 rounded-xl border border-[var(--line)] bg-[var(--paper-warm)] p-5">
          <p className={MONO + " text-3xl font-extrabold text-[var(--clay)]"}>{yards.toFixed(1)} yd</p>
          <p className="mt-2 text-sm text-[var(--ink-soft)]">
            {loads} {loads === 1 ? "load" : "loads"} at {cap} yd
            {cost > 0 && ` · $${Math.round(cost).toLocaleString("en-US")} in material at $${price}/yd`}
          </p>
          {yards > 12 && <p className="mt-2 text-sm text-[var(--clay)]">Over 12 yd. Walk this one in person first.</p>}
        </div>
      )}
    </main>
  );
}
