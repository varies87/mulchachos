"use client";

import { useState } from "react";

export interface Pick { id: string; name: string; phone: string | null; address: string | null }

/** Type a few letters to find someone. With no match, what you typed becomes a new person. */
export default function CustomerPicker({ people, className }: { people: Pick[]; className: string }) {
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Pick | null>(null);
  const t = q.trim().toLowerCase();
  const d = t.replace(/\D/g, "");
  const hits = t.length < 2 || picked ? [] : people.filter((p) =>
    p.name.toLowerCase().includes(t) || p.address?.toLowerCase().includes(t) || (d.length >= 3 && (p.phone ?? "").replace(/\D/g, "").includes(d))).slice(0, 6);

  return (
    <div>
      <input type="hidden" name="customer_id" value={picked?.id ?? ""} />
      <input name="name" required autoComplete="off" value={q} onChange={(e) => { setQ(e.target.value); setPicked(null); }} placeholder="Name, street or phone" aria-label="Customer" className={className} />
      {hits.length > 0 && (
        <ul className="mt-1 overflow-hidden rounded-lg border border-[var(--line)]">
          {hits.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => { setPicked(p); setQ(p.name); }} className="block w-full border-b border-[var(--line)] px-3 py-2.5 text-left text-sm">
                {p.name} <span className="text-[var(--muted)]">{p.address ?? p.phone}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {picked ? (
        <p className="mt-1 text-xs text-[var(--success)]">Already a client. Leave the phone and address blank.</p>
      ) : t.length >= 2 && hits.length === 0 ? (
        <p className="mt-1 text-xs text-[var(--muted)]">New person. Add their phone and address below.</p>
      ) : null}
    </div>
  );
}
