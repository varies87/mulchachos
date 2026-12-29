import type { Customer, Job } from "@/lib/tracker";

const last10 = (s: string | null | undefined) => (s ?? "").replace(/\D/g, "").slice(-10);

/** The client this phone or email belongs to, so a repeat customer is never added twice. */
export function findCustomer<T extends Pick<Customer, "phone" | "email">>(customers: T[], phone: string | null, email: string | null): T | null {
  const p = last10(phone);
  const e = email?.trim().toLowerCase();
  return (
    (p.length === 10 ? customers.find((c) => last10(c.phone) === p) : undefined) ??
    (e ? customers.find((c) => c.email?.trim().toLowerCase() === e) : undefined) ??
    null
  );
}

/** "3 jobs, $1,240" of finished work, or null for someone who hasn't bought yet. */
export function history(customerId: string, jobs: Job[]): { jobs: number; spent: number } | null {
  const done = jobs.filter((j) => j.customer_id === customerId && j.status === "Completed");
  return done.length ? { jobs: done.length, spent: done.reduce((s, j) => s + (j.price ?? 0), 0) } : null;
}

/** Date and time as Dallas sees it. The server itself runs on UTC. */
export const dallasTime = (iso: string) =>
  new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Chicago" });

/** Notes without the bookkeeping tag left by the ledger and Jobber imports. */
export const tidyNotes = (notes: string | null) => notes?.replace(/^\[(ledger|jobber) import [^\]]*\]\s*/, "") || null;
