import Link from "next/link";
import { rockAnswer } from "@/app/admin/tracker-actions";
import type { RockPerson } from "@/lib/rock";
import { money, smsHref } from "@/lib/tracker";

const BTN = "rounded-lg px-4 py-2.5 text-sm ";

/** One mulch customer worth asking about rock. */
export default function RockCard({ p, waiting = false }: { p: RockPerson; waiting?: boolean }) {
  return (
    <li className="rounded-xl border border-[var(--line)] p-4">
      <div className="flex items-baseline justify-between gap-3">
        <Link href={`/admin/clients/${p.customer.id}`} prefetch={false} className="font-semibold">{p.customer.name}</Link>
        <span className="shrink-0 text-sm text-[var(--muted)]">{money(p.spent)}</span>
      </div>
      <p className="mt-1 text-sm text-[var(--muted)]">{p.why.join(" · ")}</p>
      {!waiting && <p className="mt-3 rounded-lg bg-[var(--paper-deep)] p-3 text-sm leading-relaxed">{p.text}</p>}
      <form action={rockAnswer} className="mt-3 flex flex-wrap gap-2">
        <input type="hidden" name="customer_id" value={p.customer.id} />
        {!waiting && <a href={smsHref(p.customer.phone, p.text) ?? undefined} className={BTN + "bg-[var(--clay)] font-medium text-[var(--on-clay)]"}>Text</a>}
        {!waiting && <button name="result" value="done" className={BTN + "border border-[var(--line-strong)]"}>Texted</button>}
        {!waiting && <button name="result" value="skip" className={BTN + "text-[var(--muted)]"}>Skip</button>}
        <button name="result" value="yes" className={BTN + "bg-[var(--success)] font-medium text-[var(--on-success)]"}>They&apos;re interested</button>
      </form>
    </li>
  );
}
