import type { Metadata, Viewport } from "next";
import { supabasePublic } from "@/lib/supabase-public";
import { addDays, dayLabel, todayDallas, wallParts } from "@/lib/tracker";
import type { CrewHome, CrewJobView } from "@/lib/crew";
import CrewJob from "@/components/crew/CrewJob";
import InstallCard from "@/components/crew/InstallCard";
import NotifyCard from "@/components/crew/NotifyCard";

// A worker's own page. The link is the key: no sign-in. The database function
// behind it returns only his jobs, and never a price.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ key: string }> }): Promise<Metadata> {
  const { key } = await params;
  return {
    title: { absolute: "Mulchachos Jobs" },
    description: "Your jobs.",
    robots: { index: false, follow: false },
    referrer: "no-referrer",
    openGraph: { title: "Mulchachos Jobs", description: "Your jobs." },
    manifest: /^[0-9a-f]{32}$/.test(key) ? `/crew/${key}/manifest` : undefined,
    appleWebApp: { capable: true, title: "Mulchachos", statusBarStyle: "default" },
  };
}
export const viewport: Viewport = { themeColor: "#FFFFFF" };

export default async function CrewPage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const ok = /^[0-9a-f]{32}$/.test(key);
  const [{ data, error }, { data: pushKey }] = ok
    ? await Promise.all([supabasePublic().rpc("crew_home", { k: key }), supabasePublic().rpc("crew_push_key", { k: key })])
    : [{ data: null, error: null }, { data: null }];
  const home = data as CrewHome | null;

  if (!home) {
    return (
      <main className="mx-auto max-w-md px-6 pb-16 pt-[max(6rem,env(safe-area-inset-top))] text-center">
        <h1 className="text-2xl font-extrabold">{error ? "Your jobs didn't load." : "This link is off."}</h1>
        <p className="mt-3 text-lg text-[var(--ink-soft)]">{error ? "Check your signal, then open it again." : "Text Harrison and he can send you a new one."}</p>
      </main>
    );
  }

  const today = todayDallas();
  const day = (j: CrewJobView) => wallParts(j.at).date;
  const open = home.jobs.filter((j) => !j.report);
  const late = open.filter((j) => day(j) < today);
  const sent = home.jobs.filter((j) => j.report);
  const days = [...new Set(open.map(day).filter((d) => d >= today))];
  const first = home.name.split(/\s+/)[0];

  return (
    <main className="mx-auto min-h-screen max-w-md px-5 pb-[calc(4rem+env(safe-area-inset-bottom))] pt-[calc(1.75rem+env(safe-area-inset-top))]">
      <p className="text-sm font-semibold text-[var(--clay)]">Mulchachos</p>
      <h1 className="mt-1 text-3xl font-extrabold tracking-tight">Hey {first}.</h1>
      <InstallCard crewKey={key} />
      <NotifyCard crewKey={key} pushKey={(pushKey as string | null) ?? null} />

      {late.length > 0 && (
        <Group title="Still need your hours">
          {late.map((j) => <CrewJob key={j.id} job={j} crewKey={key} me={first} when={dayLabel(day(j), today)} canFinish />)}
        </Group>
      )}
      {!days.includes(today) && (
        <Group title="Today"><p className="rounded-2xl bg-[var(--paper-warm)] p-5 text-lg text-[var(--ink-soft)]">{sent.some((j) => day(j) === today) ? "All done for today." : "No jobs today."}</p></Group>
      )}
      {days.map((d) => (
        <Group key={d} title={d === today || d === addDays(today, 1) ? `${dayLabel(d, today)}, ${longDay(d)}` : longDay(d)}>
          {open.filter((j) => day(j) === d).map((j) => <CrewJob key={j.id} job={j} crewKey={key} me={first} canFinish={d === today} isToday={d === today} />)}
        </Group>
      ))}
      {sent.length > 0 && (
        <Group title="Done">
          {sent.map((j) => <CrewJob key={j.id} job={j} crewKey={key} me={first} when={dayLabel(day(j), today)} canFinish />)}
        </Group>
      )}
    </main>
  );
}

const longDay = (d: string) =>
  new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="mb-3 text-lg font-bold">{title}</h2>
      <div className="space-y-4">{children}</div>
    </section>
  );
}
