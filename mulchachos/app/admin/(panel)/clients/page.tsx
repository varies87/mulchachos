import Link from "next/link";
import ClientList from "@/components/admin/ClientList";
import { getCustomers, getJobs } from "@/lib/admin-data";
import { saveCustomer } from "../../tracker-actions";
import { relationships, repeatRate } from "@/lib/lifecycle";
import { isWinterBuyer } from "@/lib/spring";
import { buildFollowUps, draftMessage, KIND_LABEL, smsHref } from "@/lib/tracker";

export const dynamic = "force-dynamic";

const input =
  "w-full rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3 py-2.5 text-sm focus:border-[var(--clay)] focus:outline-none";

export default async function ClientsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { view } = await searchParams;
  const [customers, jobs] = await Promise.all([getCustomers(), getJobs()]);
  const byCustomer = new Map<string, typeof jobs>();
  for (const x of jobs) byCustomer.set(x.customer_id, [...(byCustomer.get(x.customer_id) ?? []), x]);

  const rel = relationships(customers, jobs);
  // One card per check-in, so nobody is hidden by also being booked or having two due.
  const checkIns = buildFollowUps(customers, jobs).filter((f) => f.days <= 7).map((f) => {
    const message = draftMessage(f);
    return {
      key: f.key, customerId: f.customer.id, jobId: f.job?.id ?? "", kind: f.kind, label: KIND_LABEL[f.kind], days: f.days,
      name: f.customer.name, phone: f.customer.phone, message, sms: smsHref(f.customer.phone, message),
      did: [f.job?.material, f.job?.detail].filter(Boolean).join(": "), mentioned: f.customer.future_projects,
    };
  });
  const { buyers, repeat } = repeatRate(jobs);

  const rows = customers
    .map((cu) => {
      const mine = byCustomer.get(cu.id) ?? [];
      const r = rel.get(cu.id)!;
      const done = mine.filter((x) => x.status === "Completed");
      const open = mine.filter((x) => x.status === "Quoted" || x.status === "Scheduled");
      return {
        stage: r.stage, next: r.next,
        id: cu.id, name: cu.name, phone: cu.phone, address: cu.address, email: cu.email, reviewed: cu.left_review, winter: isWinterBuyer(mine),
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

      <ClientList key={view ?? "all"} rows={rows} checkIns={checkIns} startDue={view === "due"} />

      <Link href="/admin/map" className="mt-6 inline-block py-2 text-sm text-[var(--muted)] underline underline-offset-4">See everyone on a map</Link>

      <details className="mt-4 rounded-xl border border-dashed border-[var(--line-strong)] p-4">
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
