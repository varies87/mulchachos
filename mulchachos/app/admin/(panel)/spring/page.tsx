import CopyEmails from "@/components/admin/CopyEmails";
import PhoneRow from "@/components/admin/PhoneRow";
import ReorderCard from "@/components/admin/ReorderCard";
import RockCard from "@/components/admin/RockCard";
import { getCustomers, getJobs, getSb } from "@/lib/admin-data";
import { BAGS_PER_YARD } from "@/lib/pricing";
import { rockList } from "@/lib/rock";
import { areaOf, springList, type SpringPerson } from "@/lib/spring";
import { DAILY_TEXTS, MAX_TEXTS, money, todayDallas } from "@/lib/tracker";

export const dynamic = "force-dynamic";

const LOOK: Record<string, string> = { Venmo: "Venmo", Facebook: "Facebook messages", iMessage: "your texts", Nextdoor: "Nextdoor messages", Check: "the check" };

export default async function ReorderPage() {
  const sb = await getSb();
  const today = todayDallas();
  const [customers, jobs, { data: signups }, { data: mulch }, { count: sent }] = await Promise.all([
    getCustomers(),
    getJobs(),
    sb.from("spring_reminders").select("id,email,created_at").is("unsubscribed_at", null).order("created_at", { ascending: false }),
    sb.from("materials").select("name,cost_per_yard").eq("category", "mulch").eq("active", true).order("sort_order"),
    sb.from("crm_touches").select("id", { count: "exact", head: true }).eq("kind", "season").eq("sent_on", today),
  ]);
  // Today's price a bag, from the Prices page.
  const hardwood = (mulch ?? []).find((m) => /hardwood/i.test(m.name)) ?? mulch?.[0];
  const rate = hardwood ? Math.round((Number(hardwood.cost_per_yard) / BAGS_PER_YARD) * 100) / 100 : 8;
  const { round, open, best, inWinter, winter, people, texted, noPhone } = springList(customers, jobs, today, rate);
  const rock = rockList(customers, jobs, today);
  const left = Math.max(0, DAILY_TEXTS - (sent ?? 0));
  const ten = best.slice(0, open ? left : DAILY_TEXTS);
  const opens = new Date(round.opens + "T12:00:00Z").toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
  const days = Math.ceil(best.length / DAILY_TEXTS);
  const season = round.name === "spring" ? "Spring" : "Fall";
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

      <section className="mt-8">
        {open ? (
          <>
            <h2>{ten.length ? `Today's texts (${ten.length})` : "Done for today"}</h2>
            <p className="mt-1 text-sm text-[var(--muted)]">
              {ten.length ? `Best customers first. ${best.length} left, about ${days} ${days === 1 ? "day" : "days"} at ${DAILY_TEXTS} a day.` : best.length ? `${best.length} left. The next ${DAILY_TEXTS} show up tomorrow.` : "Everyone has been asked this round."}
            </p>
            <ul className="mt-3 space-y-3">{ten.map((p) => <ReorderCard key={p.customer.id} p={p} />)}</ul>
          </>
        ) : (
          <>
            <h2>{season} round opens {opens}</h2>
            <p className="mt-1 text-sm text-[var(--muted)]">{DAILY_TEXTS} texts a day, best customers first. {best.length} people, about {days} days. Nobody gets more than {MAX_TEXTS} sales texts a year.</p>
            <div className="mt-3"><Fold title="First up" n={ten.length}><ol className="mt-3 space-y-1.5 text-sm">{ten.map((p) => <li key={p.customer.id} className="flex justify-between gap-3"><span>{p.customer.name}</span><span className="text-[var(--muted)]">{p.jobs} {p.jobs === 1 ? "job" : "jobs"} · {money(p.spent)}</span></li>)}</ol></Fold></div>
          </>
        )}
      </section>

      {(rock.ask.length > 0 || rock.asked.length > 0) && (
        <section className="mt-8">
          <h2>Offer them rock</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">Mulch customers who have never bought rock, most likely first. It counts as one of their {MAX_TEXTS} texts a year.</p>
          <div className="mt-3 space-y-3">
            <Fold title="To ask" n={rock.ask.length}>
              <ul className="mt-4 space-y-3">{rock.ask.map((p) => <RockCard key={p.customer.id} p={p} />)}</ul>
            </Fold>
            {rock.asked.length > 0 && (
              <Fold title="Asked" n={rock.asked.length}>
                <ul className="mt-4 space-y-3">{rock.asked.map((p) => <RockCard key={p.customer.id} p={p} waiting />)}</ul>
              </Fold>
            )}
          </div>
        </section>
      )}

      {inWinter && !open && (
        <section className="mt-8">
          <h2>Buys in winter ({winter.length})</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">They&apos;ve hired you between November and February. Ask them now, while it&apos;s slow.</p>
          {winter.length === 0 ? <Empty>Everyone here has been asked.</Empty> : <ul className="mt-3 space-y-3">{winter.map((p) => <ReorderCard key={p.customer.id} p={p} />)}</ul>}
        </section>
      )}

      <section className="mt-9">
        <h2>{season} {round.year}, by area ({people.length})</h2>
        <p className="mt-1 text-sm text-[var(--muted)]">Everyone still to text, grouped so nearby jobs can land on the same day.</p>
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
