import type { Metadata, Viewport } from "next";
import { supabasePublic } from "@/lib/supabase-public";
import { todayDallas } from "@/lib/tracker";
import type { CrewHome } from "@/lib/crew";
import type { Busy } from "@/lib/busy";
import CrewSchedule from "@/components/crew/CrewSchedule";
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
    appleWebApp: { capable: true, title: "Mulchachos", statusBarStyle: "black" },
  };
}
export const viewport: Viewport = { themeColor: "#131516" };

export default async function CrewPage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const ok = /^[0-9a-f]{32}$/.test(key);
  const sb = supabasePublic();
  const [{ data, error }, { data: pushKey }, { data: busy }] = ok
    ? await Promise.all([sb.rpc("crew_home", { k: key }), sb.rpc("crew_push_key", { k: key }), sb.rpc("crew_busy", { k: key })])
    : [{ data: null, error: null }, { data: null }, { data: null }];
  const home = data as CrewHome | null;

  if (!home) {
    return (
      <div className="admin-shell min-h-screen">
        <main className="mx-auto max-w-md px-6 pb-16 pt-[max(6rem,env(safe-area-inset-top))] text-center">
          <h1>{error ? "Your jobs didn't load." : "This link is off."}</h1>
          <p className="mt-3 text-[var(--ink-soft)]">{error ? "Check your signal, then open it again." : "Text Harrison and he can send you a new one."}</p>
        </main>
      </div>
    );
  }

  const first = home.name.split(/\s+/)[0];
  const hour = Number(new Date().toLocaleString("en-US", { hour: "numeric", hourCycle: "h23", timeZone: "America/Chicago" }));
  return (
    <div className="admin-shell min-h-screen">
      <main className="mx-auto max-w-2xl px-5 pb-[calc(4rem+env(safe-area-inset-bottom))] pt-[calc(2rem+env(safe-area-inset-top))]">
        <h1>{hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening"}, {first}.</h1>
        <InstallCard crewKey={key} />
        <NotifyCard crewKey={key} pushKey={(pushKey as string | null) ?? null} />
        <CrewSchedule crewKey={key} me={first} jobs={home.jobs} rate={Number(home.rate)} owed={Number(home.owed)} busy={(busy as Busy[] | null) ?? []} today={todayDallas()} />
      </main>
    </div>
  );
}
