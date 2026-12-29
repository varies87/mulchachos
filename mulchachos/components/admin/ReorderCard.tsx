"use client";

import Link from "next/link";
import { useState } from "react";
import { bookReorder, markSpringDone } from "@/app/admin/tracker-actions";
import type { SpringPerson } from "@/lib/spring";
import { money, reorderText, smsHref } from "@/lib/tracker";

const BTN = "rounded-lg px-4 py-2.5 text-sm ";

/** One past customer: what they got, what to charge, the text, and what they said. */
export default function ReorderCard({ p, waiting = false }: { p: SpringPerson; waiting?: boolean }) {
  const [price, setPrice] = useState(p.price ? String(p.price) : "");
  const amount = Number(price) > 0 ? Number(price) : null;
  const text = reorderText(p, amount);
  const month = new Date(p.last + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
  const yes = (
    <form action={bookReorder}>
      <input type="hidden" name="customer_id" value={p.customer.id} />
      <input type="hidden" name="material" value={p.mulch ? "Mulch" : "Rock"} />
      <input type="hidden" name="detail" value={p.bags ? `${p.bags} bags mulch (reorder)` : "Reorder"} />
      <input type="hidden" name="price" value={price} />
      <button className={BTN + "bg-[var(--success)] font-medium text-[var(--on-success)]"}>They said yes</button>
    </form>
  );
  return (
    <li className="rounded-xl border border-[var(--line)] p-4">
      <div className="flex items-baseline justify-between gap-3">
        <Link href={`/admin/clients/${p.customer.id}`} prefetch={false} className="font-semibold">{p.customer.name}</Link>
        <span className="shrink-0 text-sm text-[var(--muted)]">{p.jobs} {p.jobs === 1 ? "job" : "jobs"} · {money(p.spent)}</span>
      </div>
      <p className="mt-1 text-sm text-[var(--muted)]">{month}: {p.did}{p.paid ? `, ${money(p.paid)}` : ""}</p>
      {p.mulch && (
        <label className="mt-3 flex items-center gap-2 text-sm">
          Price this time $
          <input type="number" inputMode="decimal" min="0" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="none" className="w-24 rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3 py-2 text-base" />
        </label>
      )}
      {!waiting && <p className="mt-3 rounded-lg bg-[var(--paper-deep)] p-3 text-sm leading-relaxed">{text}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        {!waiting && <a href={smsHref(p.customer.phone, text) ?? undefined} className={BTN + "bg-[var(--clay)] font-medium text-[var(--on-clay)]"}>Text</a>}
        {!waiting && (
          <form action={markSpringDone}>
            <input type="hidden" name="customer_id" value={p.customer.id} />
            <button name="result" value="done" className={BTN + "border border-[var(--line-strong)]"}>Texted</button>
            <button name="result" value="skip" className={BTN + "text-[var(--muted)]"}>Skip</button>
          </form>
        )}
        {yes}
      </div>
    </li>
  );
}
