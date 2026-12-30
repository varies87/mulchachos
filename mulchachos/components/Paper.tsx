import Image from "next/image";
import PrintButton from "./PrintButton";
import { PHONE } from "./SiteHeader";
import { exact } from "@/lib/tracker";

export const SMALL = "text-sm text-[var(--ink-soft)]";

export interface PaperItem { description: string; amount: number; qty?: number | null; unit?: string | null; unitPrice?: number | null }

/** The sheet a customer opens from a text or email. The quote and the invoice are both this. */
export default function Paper({ kind, no, date, name, address, title, intro, items, total, children }: {
  kind: "Quote" | "Invoice"; no?: number; date: string | null; name: string; address: string | null;
  title?: string | null; intro?: string | null; items: PaperItem[]; total: number; children: React.ReactNode;
}) {
  const who = name.replace(/\(.*?\)/g, "").trim();
  const day = date ? new Date(date + "T12:00:00Z").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }) : null;
  return (
    <main className="mx-auto max-w-xl px-5 py-8 sm:py-12">
      <div className="flex items-start justify-between gap-4">
        <Image src="/logo.png" alt="Preston Hollow Mulchachos" width={84} height={84} priority />
        <div className="text-right">
          <h1 className="text-3xl font-extrabold">{kind}</h1>
          {no != null && <p className={SMALL}>No. {no}</p>}
          {day && <p className={SMALL}>{day}</p>}
        </div>
      </div>

      {!/^(unnamed|unknown)/i.test(who) && (
        <div className="mt-8">
          <p className={SMALL}>For</p>
          <p className="text-lg font-semibold">{who}</p>
          {address && <p className={SMALL}>{address}</p>}
        </div>
      )}
      {title && <h2 className="mt-8 text-2xl font-extrabold">{title}</h2>}
      {intro && <p className={(title ? "mt-2" : "mt-8") + " text-[var(--ink-soft)]"}>{intro}</p>}

      <ul className={(title || intro ? "mt-6" : "mt-8") + " border-t border-[var(--line-strong)]"}>
        {items.map((i, n) => (
          <li key={n} className="flex justify-between gap-6 border-b border-[var(--line)] py-4">
            <div>
              <p className="whitespace-pre-line">{i.description}</p>
              {i.qty != null && i.unitPrice != null && <p className={SMALL + " mt-1"}>{i.qty}{i.unit ? ` ${i.unit.toLowerCase()}` : ""} at {exact(Number(i.unitPrice))}</p>}
            </div>
            <p className="tnum shrink-0 font-medium">{exact(Number(i.amount))}</p>
          </li>
        ))}
      </ul>
      <div className="flex items-baseline justify-between py-5">
        <p className="text-lg font-semibold">Total</p>
        <p className="tnum text-3xl font-bold">{exact(Number(total))}</p>
      </div>

      {children}

      <div className="mt-6"><PrintButton /></div>
      <p className={SMALL + " mt-10"}>Thanks for choosing the Mulchachos.<br />Preston Hollow Mulchachos · {PHONE}</p>
    </main>
  );
}

/** A dead link, or no signal. */
export function NoPaper({ kind, failed }: { kind: "quote" | "invoice"; failed: boolean }) {
  return (
    <main className="mx-auto max-w-md px-6 py-24 text-center">
      <h1 className="text-2xl font-bold">{failed ? `Your ${kind} didn't load.` : `We can't find that ${kind}.`}</h1>
      <p className="mt-3 text-[var(--ink-soft)]">{failed ? "Check your signal, then open it again." : <>Text us at <a className="underline" href={`sms:${PHONE}`}>{PHONE}</a> and we&apos;ll send a new one.</>}</p>
    </main>
  );
}
