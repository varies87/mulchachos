import ClientList from "@/components/admin/ClientList";
import { getCustomers, getJobs } from "@/lib/admin-data";
import { saveCustomer } from "../../tracker-actions";
import { relationships, repeatRate } from "@/lib/lifecycle";

export const dynamic = "force-dynamic";

const input =
  "w-full rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3 py-2.5 text-sm focus:border-[var(--clay)] focus:outline-none";

export default async function ClientsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { view } = await searchParams;
  const [customers, jobs] = await Promise.all([getCustomers(), getJobs()]);
  const byCustomer = new Map<string, typeof jobs>();
  for (const x of jobs) byCustomer.set(x.customer_id, [...(byCustomer.get(x.customer_id) ?? []), x]);

  const rel = relationships(customers, jobs);
  const { buyers, repeat } = repeatRate(jobs);

  const rows = customers
    .map((cu) => {
      const mine = byCustomer.get(cu.id) ?? [];
      const r = rel.get(cu.id)!;
      const done = mine.filter((x) => x.status === "Completed");
      const open = mine.filter((x) => x.status === "Quoted" || x.status === "Scheduled");
      return {
        stage: r.stage, next: r.next,
        id: cu.id, name: cu.name, phone: cu.phone, address: cu.address, email: cu.email, reviewed: cu.left_review,
        spent: done.reduce((s, x) => s + (x.price ?? 0), 0),
        done: done.length,
        open: open.map((x) => ({ id: x.id, status: x.status, price: x.price })),
        unpaid: done.filter((x) => !x.paid).reduce((s, x) => s + (x.price ?? 0), 0),
        last: done.map((x) => x.job_date ?? "").sort().at(-1) ?? "",
      };
    })
    // Whoever needs something soonest, then the biggest spenders.
    .sort((a, b) => (a.next?.days ?? 9999) - (b.next?.days ?? 9999) || b.spent - a.spent || a.name.localeCompare(b.name));

  return (
    <main className="mx-auto max-w-2xl px-5 py-8">
      <h1>People</h1>
      <p className="mt-1 text-sm text-[var(--muted)]">
        {customers.length} people. {repeat} of {buyers} buyers came back ({Math.round((repeat / Math.max(1, buyers)) * 100)}%).
      </p>

      <ClientList key={view ?? "all"} rows={rows} startDue={view === "due"} />

      <details className="mt-8 rounded-xl border border-dashed border-[var(--line-strong)] p-4">
        <summary className="cursor-pointer text-sm text-[var(--muted)]">Add someone</summary>
        <form action={saveCustomer} className="mt-4 grid gap-3">
          <input name="name" required placeholder="Name" className={input} />
          <input name="phone" type="tel" placeholder="Phone" className={input} />
          <input name="email" type="email" placeholder="Email" className={input} />
          <input name="address" placeholder="Street address" className={input} />
          <input name="lead_source" placeholder="Where they found you" className={input} />
          <textarea name="notes" rows={2} placeholder="Notes" className={input} />
          <button className="rounded-lg bg-[var(--clay)] px-5 py-3 font-medium text-white">Add</button>
        </form>
      </details>
    </main>
  );
}
