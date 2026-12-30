import { headers } from "next/headers";
import { getSb } from "@/lib/admin-data";
import { addCrew, setCrewActive } from "../../crew-actions";
import { smsHref, todayDallas, type Labor } from "@/lib/tracker";
import { pushKeys } from "@/lib/crew-push";
import type { CrewMember } from "@/lib/crew";
import { busyDays, busyTime, type Busy } from "@/lib/busy";
import CrewPay from "@/components/admin/CrewPay";
import { getCustomers, getJobs } from "@/lib/admin-data";
import CopyLink from "@/components/admin/CopyLink";

export const dynamic = "force-dynamic";

const input = "w-full rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3 py-2.5 text-sm focus:border-[var(--clay)] focus:outline-none";
const btn = "rounded-lg border border-[var(--line-strong)] px-3.5 py-2.5 text-sm";

export default async function CrewPage() {
  const sb = await getSb();
  const [{ data }, { data: phones }, { data: busyRows }, { data: lab }, jobs, customers] = await Promise.all([
    sb.from("crm_crew").select("*").order("active", { ascending: false }).order("name"),
    sb.from("crm_crew_push").select("crew_id"),
    sb.from("crm_crew_busy").select("*").order("start_on"),
    sb.from("crm_labor").select("*").order("created_at"),
    getJobs(),
    getCustomers(),
    pushKeys(sb), // made the first time this page opens
  ]);
  const notified = new Set((phones ?? []).map((p) => p.crew_id as string));
  const crew = (data ?? []) as CrewMember[];
  const labor = (lab ?? []) as Labor[];
  const nameOf = new Map(customers.map((x) => [x.id, x.name]));
  const whose = Object.fromEntries(jobs.map((j) => [j.id, nameOf.get(j.customer_id) ?? "Job"]));
  const today = todayDallas();
  const ahead = ((busyRows ?? []) as Busy[]).filter((b) => b.weekdays || (b.end_on ?? b.start_on) >= today);
  const h = await headers();
  const host = h.get("host") ?? "www.prestonhollowmulchachos.com";
  const base = `${host.startsWith("localhost") ? "http" : "https"}://${host}`;

  return (
    <main className="mx-auto max-w-3xl px-5 py-8">
      <h1>Crew</h1>
      <p className="mt-1.5 text-[var(--ink-soft)]">Each guy gets his own link. No sign-in. He sees only the jobs you put him on and what he made, never what you charge. With notifications on, his phone tells him when you give him a job, change the time or take him off.</p>

      <ul className="mt-5 space-y-3">
        {crew.map((c) => {
          const first = c.name.split(/\s+/)[0];
          const link = `${base}/crew/${c.key}`;
          const text = `Hey ${first}, here's your Mulchachos job link: ${link} Open it and follow the steps at the top to put it on your home screen. Then open it from there, tap Turn on notifications and tap Allow, so you hear about new jobs. You can also block off days and times you're busy. It's just for you, so don't share it.`;
          return (
            <li key={c.id} className={"rounded-xl border border-[var(--line)] p-4 " + (c.active ? "" : "opacity-60")}>
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-lg font-semibold">{c.name}</p>
                <span className={"text-sm " + (!c.active ? "text-[var(--muted)]" : notified.has(c.id) ? "text-[var(--success)]" : "text-[var(--amber)]")}>
                  {!c.active ? "Link is off" : notified.has(c.id) ? "Notifications on" : c.installed_at ? "No notifications yet" : c.opened_at ? "Opened, not on home screen" : "Hasn't opened it"}
                </span>
              </div>
              {ahead.some((b) => b.crew_id === c.id) && (
                <ul className="mt-1.5 text-sm text-[var(--ink-soft)]">
                  {ahead.filter((b) => b.crew_id === c.id).slice(0, 5).map((b) => <li key={b.id}>Busy {busyDays(b).replace(/^Every/, "every")}, {busyTime(b)}{b.note && ` (${b.note})`}</li>)}
                </ul>
              )}
              <CrewPay first={first} lines={labor.filter((l) => l.crew_id === c.id)} whose={whose} />
              <div className="mt-3 flex flex-wrap gap-2">
                {c.active && c.phone && <a href={smsHref(c.phone, text) ?? undefined} className="rounded-lg bg-[var(--clay)] px-4 py-2.5 text-sm font-medium text-white">Text {first} his link</a>}
                {c.active && <CopyLink link={link} className={btn} />}
                <form action={setCrewActive}>
                  <input type="hidden" name="id" value={c.id} />
                  <input type="hidden" name="on" value={c.active ? "0" : "1"} />
                  <button className={btn + (c.active ? " text-[var(--danger)]" : "")}>{c.active ? "Shut off his link" : "Turn on with a new link"}</button>
                </form>
              </div>
            </li>
          );
        })}
      </ul>

      <form action={addCrew} className="mt-6 grid gap-3 rounded-xl border border-[var(--line)] p-4 sm:grid-cols-[1fr_1fr_auto]">
        <input name="name" required placeholder="Name" autoComplete="off" className={input} />
        <input name="phone" type="tel" placeholder="Cell number" autoComplete="off" className={input} />
        <button className="rounded-lg bg-[var(--clay)] px-5 py-3 text-sm font-medium text-white">Add him</button>
      </form>
      <p className="mt-3 text-sm text-[var(--muted)]">To give someone a job or an estimate, open it in the Calendar and tap Pick the crew or Pick who goes.</p>
    </main>
  );
}
