import type { Metadata } from "next";
import Paper, { NoPaper, SMALL } from "@/components/Paper";
import { supabasePublic } from "@/lib/supabase-public";
import { invoiceItems, type Invoice } from "@/lib/invoice";
import { ZELLE } from "@/lib/tracker";

// Always read fresh, so a corrected price or "Paid" shows the next time they open it.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: "Your invoice from the Mulchachos" },
  description: "Preston Hollow Mulchachos",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
  openGraph: { title: "Your invoice from the Mulchachos", description: "Preston Hollow Mulchachos" },
};

export default async function InvoicePage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const { data, error } = /^[0-9a-f]{24}$/.test(key) ? await supabasePublic().rpc("invoice_view", { k: key }) : { data: null, error: null };
  const v = data as Invoice | null;
  if (!v) return <NoPaper kind="invoice" failed={!!error} />;
  return (
    <Paper kind="Invoice" no={v.no} date={v.date} name={v.name} address={v.address} items={invoiceItems(v)} total={v.total}>
      {v.paid ? (
        <p className="rounded-xl bg-[var(--success-bg)] p-5 text-lg font-semibold text-[var(--success)]">Paid. Thank you!</p>
      ) : (
        <div className="rounded-xl bg-[var(--paper-deep)] p-5">
          <p className="text-lg font-semibold">Zelle to {ZELLE}</p>
          <p className={SMALL + " mt-1"}>Want to pay another way? Just reply to our text.</p>
        </div>
      )}
    </Paper>
  );
}
