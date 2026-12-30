import type { Metadata } from "next";
import Paper, { NoPaper, SMALL, type PaperItem } from "@/components/Paper";
import { supabasePublic } from "@/lib/supabase-public";
import { BILLING } from "@/lib/pricing";
import { exact } from "@/lib/tracker";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: "Your quote from the Mulchachos" },
  description: "Preston Hollow Mulchachos",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
  openGraph: { title: "Your quote from the Mulchachos", description: "Preston Hollow Mulchachos" },
};

interface Quote { date: string; name: string; address: string | null; title: string | null; intro: string | null; notes: string | null; items: PaperItem[]; total: number }

export default async function QuotePage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const { data, error } = /^[0-9a-f]{24}$/.test(key) ? await supabasePublic().rpc("quote_view", { k: key }) : { data: null, error: null };
  const v = data as Quote | null;
  if (!v) return <NoPaper kind="quote" failed={!!error} />;
  const all = v.items.map((i) => i.description).join(" ");
  const good = [v.notes, /mulch/i.test(all) ? BILLING.mulch : null, /rock|gravel|granite|stone|pebble/i.test(all) ? BILLING.rock : null].filter((x): x is string => !!x);
  const yes = `Hi Harrison! I'd like to go ahead with the ${exact(Number(v.total))} quote${v.address ? ` for ${v.address.split(",")[0]}` : ""}. When can you come out?`;
  return (
    <Paper kind="Quote" date={v.date} name={v.name} address={v.address} title={v.title} intro={v.intro} items={v.items} total={v.total}>
      <div className="rounded-xl bg-[var(--paper-deep)] p-5">
        <p className="text-lg font-semibold">Ready to go ahead?</p>
        <p className={SMALL + " mt-1"}>Text us and we&apos;ll get you on the schedule.</p>
        <a href={`sms:+12147087503?&body=${encodeURIComponent(yes)}`} className="mt-4 inline-block rounded-full bg-[var(--clay)] px-6 py-3 font-medium text-white print:hidden">Text us to book it</a>
      </div>
      {good.length > 0 && (
        <div className="mt-8">
          <p className="font-semibold">Good to know</p>
          {good.map((g) => <p key={g} className={SMALL + " mt-2 whitespace-pre-line"}>{g}</p>)}
        </div>
      )}
    </Paper>
  );
}
