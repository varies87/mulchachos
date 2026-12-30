import type { Metadata } from "next";
import Image from "next/image";
import PrintButton from "@/components/PrintButton";
import { PHONE } from "@/components/SiteHeader";
import { supabasePublic } from "@/lib/supabase-public";
import { invoiceItems, type Invoice } from "@/lib/invoice";
import { exact, ZELLE } from "@/lib/tracker";

// Always read fresh, so a corrected price or "Paid" shows the next time they open it.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: "Your invoice from the Mulchachos" },
  description: "Preston Hollow Mulchachos",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
  openGraph: { title: "Your invoice from the Mulchachos", description: "Preston Hollow Mulchachos" },
};

const SMALL = "text-sm text-[var(--ink-soft)]";

export default async function InvoicePage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const { data, error } = /^[0-9a-f]{24}$/.test(key) ? await supabasePublic().rpc("invoice_view", { k: key }) : { data: null, error: null };
  const v = data as Invoice | null;

  if (!v) {
    return (
      <main className="mx-auto max-w-md px-6 py-24 text-center">
        <h1 className="text-2xl font-bold">{error ? "Your invoice didn't load." : "We can't find that invoice."}</h1>
        <p className="mt-3 text-[var(--ink-soft)]">{error ? "Check your signal, then open it again." : <>Text us at <a className="underline" href={`sms:${PHONE}`}>{PHONE}</a> and we&apos;ll send a new one.</>}</p>
      </main>
    );
  }

  const name = v.name.replace(/\(.*?\)/g, "").trim();
  const date = v.date ? new Date(v.date + "T12:00:00Z").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }) : null;
  return (
    <main className="mx-auto max-w-xl px-5 py-8 sm:py-12">
      <div className="flex items-start justify-between gap-4">
        <Image src="/logo.png" alt="Preston Hollow Mulchachos" width={84} height={84} priority />
        <div className="text-right">
          <h1 className="font-[family-name:var(--font-display)] text-3xl font-extrabold">{v.paid ? "Receipt" : "Invoice"}</h1>
          <p className={SMALL}>No. {v.no}</p>
          {date && <p className={SMALL}>{date}</p>}
        </div>
      </div>

      {!/^(unnamed|unknown)/i.test(name) && (
        <div className="mt-8">
          <p className={SMALL}>For</p>
          <p className="text-lg font-semibold">{name}</p>
          {v.address && <p className={SMALL}>{v.address}</p>}
        </div>
      )}

      <ul className="mt-8 border-t border-[var(--line-strong)]">
        {invoiceItems(v).map((i, n) => (
          <li key={n} className="flex justify-between gap-6 border-b border-[var(--line)] py-4">
            <div>
              <p>{i.description}</p>
              {i.qty != null && i.unitPrice != null && <p className={SMALL + " mt-1"}>{i.qty}{i.unit ? ` ${i.unit.toLowerCase()}` : ""} at {exact(Number(i.unitPrice))}</p>}
            </div>
            <p className="tnum shrink-0 font-medium">{exact(Number(i.amount))}</p>
          </li>
        ))}
      </ul>
      <div className="flex items-baseline justify-between py-5">
        <p className="text-lg font-semibold">Total</p>
        <p className="tnum text-3xl font-bold">{exact(Number(v.total))}</p>
      </div>

      {v.paid ? (
        <p className="rounded-xl bg-[var(--success-bg)] p-5 text-lg font-semibold text-[var(--success)]">Paid. Thank you!</p>
      ) : (
        <div className="rounded-xl bg-[var(--paper-deep)] p-5">
          <p className="text-lg font-semibold">Zelle to {ZELLE}</p>
          <p className={SMALL + " mt-1"}>Want to pay another way? Just reply to our text.</p>
        </div>
      )}

      <div className="mt-6"><PrintButton /></div>
      <p className={SMALL + " mt-10"}>Thanks for choosing the Mulchachos.<br />Preston Hollow Mulchachos · {PHONE}</p>
    </main>
  );
}
