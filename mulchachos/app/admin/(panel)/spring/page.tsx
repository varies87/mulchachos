import CopyEmails from "@/components/admin/CopyEmails";
import PhoneRow from "@/components/admin/PhoneRow";
import ReorderCard from "@/components/admin/ReorderCard";
import { getCustomers, getJobs, getSb } from "@/lib/admin-data";
import { BAGS_PER_YARD } from "@/lib/pricing";
import { areaOf, springList, type SpringPerson } from "@/lib/spring";
import { money, todayDallas } from "@/lib/tracker";

export const dynamic = "force-dynamic";

const LOOK: Record<string, string> = { Venmo: "Venmo", Facebook: "Facebook messages", iMessage: "your texts", Nextdoor: "Nextdoor messages", Check: "the check" };

export default async function ReorderPage() {
  const sb = await getSb();
  const [customers, jobs, { data: signups }, { data: mulch }] = await Promise.all([
    getCustomers(),
    getJobs(),
    sb.from("spring_reminders").select("id,email,created_at").is("unsubscribed_at", null).order("created_at", { ascending: false }),
    sb.from("materials").select("name,cost_per_yard").eq("category", "mulch").eq("active", true).order("sort_order"),
  ]);
  // Today's price a bag, from the Prices page.
  const hardwood = (mulch ?? []).find((m) => /hardwood/i.test(m.name)) ?? mulch?.[0];
  const rate = hardwood ? Math.round((Number(hardwood.cost_per_yard) / BAGS_PER_YARD) * 100) / 100 : 8;
  const { year, inWinter, winter, people, texted, noPhone } = springList(customers, jobs, todayDallas(), rate);
  const emails = (signups ?? []) as { id: string; email: string; created_at: string }[];

  const areas = new Map<string, SpringPerson[]>();
  for (const p of people) areas.set(areaOf(p.customer), [...(areas.get(areaOf(p.customer)) ?? []), p]);
  const groups = [...areas].sort((a, b) => Number(/on file/.test(a[0])) - Number(/on file/.test(b[0])) || b[1].length - a[1].length);

  return (
    <main className="mx-auto max-w-2xl px-5 py-8">
      <h1>Reorder</h1>
      <p className="mt-1 text-sm text-[var(--muted)]">
        {winter.length + people.length} past customers to ask, {texted.length} done. Mulch is priced at ${rate} a bag.
      </p>

      {inWinter && (
        <section className="mt-8">
          <h2>Buys in winter ({winter.length})</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">They&apos;ve hired you between November and February. Ask them now, while it&apos;s slow.</p>
          {winter.length === 0 ? <Empty>Everyone here has been asked.</Empty> : <ul className="mt-3 space-y-3">{winter.map((p) => <ReorderCard key={p.customer.id} p={p} />)}</ul>}
        </section>
      )}

      <section className="mt-9">
        <h2>Spring {year}, by area ({people.length})</h2>
        <p className="mt-1 text-sm text-[var(--muted)]">Start mid-February, one area at a time, so nearby jobs land on the same day.</p>
        <div className="mt-3 space-y-3">
          {groups.map(([area, list]) => (
            <Fold key={area} title={area} n={list.length}>
              <ul className="mt-4 space-y-3">{list.map((p) => <ReorderCard key={p.customer.id} p={p} />)}</ul>
            </Fold>
          ))}
        </div>
      </section>

      <section className="mt-9 space-y-3">
        <h2>Everything else</h2>
        <Fold title="Texted or skipped" n={texted.length}>
          <p className="mt-2 text-sm text-[var(--muted)]">Tap yes when someone writes back.</p>
          <ul className="mt-4 space-y-3">{texted.map((p) => <ReorderCard key={p.customer.id} p={p} waiting />)}</ul>
        </Fold>
        <Fold title="Missing a phone number" n={noPhone.length}>
          <p className="mb-3 mt-2 text-sm text-[var(--muted)]">Biggest spenders first. Save a number and they join the list.</p>
          <ul>
            {noPhone.map((x) => (
              <PhoneRow key={x.customer.id} id={x.customer.id} name={x.customer.name} about={[
                money(x.spent),
                `last ${new Date(x.last + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" })}`,
                x.winter ? "winter buyer" : null,
                x.customer.address,
                x.source && LOOK[x.source] ? `check ${LOOK[x.source]}`.replace("check the check", "paid by check") : null,
              ].filter(Boolean).join(" · ")} />
            ))}
          </ul>
        </Fold>
        <Fold title="Website sign-ups" n={emails.length}>
          {emails.length === 0 ? <Empty>People who ask for a spring reminder on the website show here.</Empty> : (
            <>
              <ul className="mb-3 mt-3 space-y-1 text-sm">{emails.map((e) => <li key={e.id} className="break-all">{e.email}</li>)}</ul>
              <CopyEmails emails={emails.map((e) => e.email)} />
              <p className="mt-2 text-xs text-[var(--muted)]">Paste into BCC so nobody sees the others.</p>
            </>
          )}
        </Fold>
      </section>
    </main>
  );
}

function Fold({ title, n, children }: { title: string; n: number; children: React.ReactNode }) {
  return (
    <details className="rounded-xl border border-[var(--line)] p-4">
      <summary className="cursor-pointer font-semibold">{title} <span className="font-normal text-[var(--muted)]">· {n}</span></summary>
      {children}
    </details>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="mt-3 text-sm text-[var(--muted)]">{children}</p>;
}
