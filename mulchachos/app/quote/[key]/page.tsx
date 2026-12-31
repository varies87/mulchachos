import type { Metadata } from "next";
import Paper, { NoPaper, SMALL, type PaperItem } from "@/components/Paper";
import AcceptQuote from "@/components/AcceptQuote";
import type { QuoteState } from "./actions";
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

interface Quote { date: string; name: string; address: string | null; title: string | null; intro: string | null; notes: string | null; items: PaperItem[]; total: number; state?: QuoteState; booked?: string | null }

export default async function QuotePage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const { data, error } = /^[0-9a-f]{24}$/.test(key) ? await supabasePublic().rpc("quote_view", { k: key }) : { data: null, error: null };
  const v = data as Quote | null;
  if (!v) return <NoPaper kind="quote" failed={!!error} />;
  const all = v.items.map((i) => i.description).join(" ");
  const good = [v.notes, /mulch/i.test(all) ? BILLING.mulch : null, /rock|gravel|granite|stone|pebble/i.test(all) ? BILLING.rock : null].filter((x): x is string => !!x);
  const ask = `Hi Harrison! I have a question about the ${exact(Number(v.total))} quote${v.address ? ` for ${v.address.split(",")[0]}` : ""}.`;
  const booked = v.booked ? new Date(v.booked + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" }) : null;
  return (
    <Paper kind="Quote" date={v.date} name={v.name} address={v.address} title={v.title} intro={v.intro} items={v.items} total={v.total}>
      <div className="rounded-xl bg-[var(--paper-deep)] p-5">
        <AcceptQuote k={key} state={v.state ?? "open"} total={exact(Number(v.total))} booked={booked} question={`sms:+12147087503?&body=${encodeURIComponent(ask)}`} />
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
