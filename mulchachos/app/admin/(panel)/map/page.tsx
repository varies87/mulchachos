import CustomerMap, { type Area, type Pin } from "@/components/admin/CustomerMap";
import { getCustomers, getJobs } from "@/lib/admin-data";
import { hasStreet } from "@/lib/geocode";
import { areaOf } from "@/lib/spring";
import type { Job } from "@/lib/tracker";

export const dynamic = "force-dynamic";

export default async function MapPage() {
  const [customers, jobs] = await Promise.all([getCustomers(), getJobs()]);
  const done = new Map<string, Job[]>();
  for (const j of jobs) if (j.status === "Completed") done.set(j.customer_id, [...(done.get(j.customer_id) ?? []), j]);

  const buyers = customers.filter((c) => done.has(c.id));
  const pins: Pin[] = [];
  const areas = new Map<string, Area>();
  for (const c of buyers) {
    if (c.lat == null || c.lng == null) continue;
    const mine = done.get(c.id)!;
    const spent = mine.reduce((s, j) => s + (j.price ?? 0), 0);
    pins.push({
      id: c.id, name: c.name, address: c.address ?? "", lat: c.lat, lng: c.lng, jobs: mine.length, spent,
      last: mine.map((j) => j.job_date ?? "").sort().at(-1) || null,
      mulch: mine.some((j) => j.material === "Mulch"), rock: mine.some((j) => j.material === "Rock"),
    });
    const key = areaOf(c);
    const a = areas.get(key) ?? { name: key, houses: 0, sales: 0, lat: 0, lng: 0 };
    areas.set(key, { ...a, houses: a.houses + 1, sales: a.sales + spent, lat: a.lat + c.lat, lng: a.lng + c.lng });
  }
  const list = [...areas.values()].map((a) => ({ ...a, lat: a.lat / a.houses, lng: a.lng / a.houses })).sort((a, b) => b.houses - a.houses || b.sales - a.sales);

  return (
    <main className="mx-auto max-w-5xl px-5 py-8">
      <h1>Map</h1>
      <p className="mt-1 text-sm text-[var(--muted)]">
        {pins.length} houses you&apos;ve done. {buyers.length - pins.length} more have no full address saved.
      </p>
      <CustomerMap pins={pins} areas={list} waiting={customers.some((c) => hasStreet(c.address) && c.address !== c.geo_address)} />
    </main>
  );
}
