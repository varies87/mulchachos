import Link from "next/link";
import CopyEmails from "@/components/admin/CopyEmails";
import { getCustomers, getJobs, getSb } from "@/lib/admin-data";
import { areaOf, springList, type SpringPerson } from "@/lib/spring";
import { money, smsHref, todayDallas } from "@/lib/tracker";
import { markSpringDone } from "../../tracker-actions";

export const dynamic = "force-dynamic";

const DISPLAY = "font-[family-name:var(--font-display)]";
const MONO = "font-[family-name:var(--font-mono)]";

export default async function SpringPage() {
  const sb = await getSb();
  const [customers, jobs, { data: signups }] = await Promise.all([
    getCustomers(),
    getJobs(),
    sb.from("spring_reminders").select("id,email,created_at").is("unsubscribed_at", null).order("created_at", { ascending: false }),
  ]);
  const { year, people, texted, noPhone } = springList(customers, jobs, todayDallas());
  const emails = (signups ?? []) as { id: string; email: string; created_at: string }[];

  const areas = new Map<string, SpringPerson[]>();
  for (const p of people) areas.set(areaOf(p.customer), [...(areas.get(areaOf(p.customer)) ?? []), p]);
  const groups = [...areas].sort((a, b) => Number(/on file/.test(a[0])) - Number(/on file/.test(b[0])) || b[1].length - a[1].length);

  return (
    <main className="mx-auto max-w-2xl px-5 py-8">
      <h1 className={DISPLAY + " text-3xl font-extrabold tracking-tight"}>Spring {year}</h1>
      <p className="mt-2 text-[var(--ink-soft)]">
        {people.length} past customers to text, {texted} done. Mid-February is a good time to start, one area at a time, so nearby jobs land on the same day.
      </p>
      {noPhone > 0 && <p className="mt-1 text-sm text-[var(--muted)]">{noPhone} more have no phone number on file.</p>}

      <section className="mt-8">
        <h2 className={DISPLAY + " text-lg font-extrabold"}>Asked for a reminder ({emails.length})</h2>
        {emails.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-[var(--line-strong)] p-5 text-sm text-[var(--muted)]">People who sign up on the website show here.</p>
        ) : (
          <div className="mt-3 rounded-xl border border-[var(--line)] p-4">
            <ul className="mb-3 space-y-1 text-sm">{emails.map((e) => <li key={e.id} className="break-all">{e.email}</li>)}</ul>
            <CopyEmails emails={emails.map((e) => e.email)} />
            <p className="mt-2 text-xs text-[var(--muted)]">Paste into BCC so nobody sees the others.</p>
          </div>
        )}
      </section>

      <h2 className={DISPLAY + " mt-9 text-lg font-extrabold"}>Past customers by area</h2>
      <div className="mt-3 space-y-3">
        {groups.map(([area, list]) => (
          <details key={area} className="rounded-xl border border-[var(--line)] p-4">
            <summary className="cursor-pointer font-semibold">{area} <span className="font-normal text-[var(--muted)]">· {list.length}</span></summary>
            <ul className="mt-4 space-y-4">
              {list.map((p) => (
                <li key={p.customer.id} className="border-t border-[var(--line)] pt-4">
                  <div className="flex items-baseline justify-between gap-3">
                    <Link href={`/admin/clients/${p.customer.id}`} prefetch={false} className="font-medium hover:text-[var(--clay)]">{p.customer.name}</Link>
                    <span className={MONO + " tnum text-xs text-[var(--muted)]"}>{p.jobs} {p.jobs === 1 ? "job" : "jobs"} · {money(p.spent)}</span>
                  </div>
                  <p className="mt-2 text-sm text-[var(--ink-soft)]">{p.message}</p>
                  <div className="mt-3 flex gap-2">
                    <a href={smsHref(p.customer.phone, p.message) ?? undefined} className="rounded-lg bg-[var(--clay)] px-4 py-2.5 text-sm font-medium text-white">Text</a>
                    <form action={markSpringDone}>
                      <input type="hidden" name="customer_id" value={p.customer.id} />
                      <button className="rounded-lg border border-[var(--line-strong)] px-4 py-2.5 text-sm">Done or skip</button>
                    </form>
                  </div>
                </li>
              ))}
            </ul>
          </details>
        ))}
      </div>
    </main>
  );
}
