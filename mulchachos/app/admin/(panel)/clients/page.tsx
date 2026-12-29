import ClientList from "@/components/admin/ClientList";
import { getCustomers, getJobs } from "@/lib/admin-data";
import { saveCustomer } from "../../tracker-actions";
import { money } from "@/lib/tracker";

export const dynamic = "force-dynamic";

const DISPLAY = "font-[family-name:var(--font-display)]";
const input =
  "w-full rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3 py-2.5 text-sm focus:border-[var(--clay)] focus:outline-none";

export default async function ClientsPage() {
  const [customers, jobs] = await Promise.all([getCustomers(), getJobs()]);
  const byCustomer = new Map<string, typeof jobs>();
  for (const x of jobs) byCustomer.set(x.customer_id, [...(byCustomer.get(x.customer_id) ?? []), x]);

  const rows = customers
    .map((cu) => {
      const mine = byCustomer.get(cu.id) ?? [];
      const done = mine.filter((x) => x.status === "Completed");
      const open = mine.filter((x) => x.status === "Quoted" || x.status === "Scheduled");
      return {
        id: cu.id, name: cu.name, phone: cu.phone, address: cu.address, email: cu.email, reviewed: cu.left_review,
        spent: done.reduce((s, x) => s + (x.price ?? 0), 0),
        done: done.length,
        open: open.map((x) => ({ id: x.id, status: x.status, price: x.price })),
        unpaid: done.filter((x) => !x.paid).reduce((s, x) => s + (x.price ?? 0), 0),
        last: done.map((x) => x.job_date ?? "").sort().at(-1) ?? "",
      };
    })
    // Customers with work in motion first, then biggest spenders.
    .sort((a, b) => b.open.length - a.open.length || b.spent - a.spent || a.name.localeCompare(b.name));

  const revenue = rows.reduce((s, r) => s + r.spent, 0);
  const completed = jobs.filter((x) => x.status === "Completed").length;

  return (
    <main className="mx-auto max-w-2xl px-5 py-8">
      <h1 className={DISPLAY + " text-3xl font-extrabold tracking-tight"}>Clients</h1>
      <p className="mt-2 text-[var(--ink-soft)]">
        {customers.length} on the books, {completed} jobs done, {money(revenue)} earned.
      </p>

      <ClientList rows={rows} />

      <details className="mt-8 rounded-xl border border-dashed border-[var(--line-strong)] p-4">
        <summary className="cursor-pointer text-sm text-[var(--muted)]">Add a client</summary>
        <form action={saveCustomer} className="mt-4 grid gap-3">
          <input name="name" required placeholder="Name" className={input} />
          <input name="phone" type="tel" placeholder="Phone" className={input} />
          <input name="email" type="email" placeholder="Email" className={input} />
          <input name="address" placeholder="Street address" className={input} />
          <input name="lead_source" placeholder="Where they found you" className={input} />
          <textarea name="notes" rows={2} placeholder="Notes" className={input} />
          <button className="rounded-lg bg-[var(--clay)] px-5 py-3 font-medium text-white">Add client</button>
        </form>
      </details>
    </main>
  );
}
