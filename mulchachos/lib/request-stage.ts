import { findCustomer } from "@/lib/people";
import { nowDallas, type Customer, type Job } from "@/lib/tracker";

interface Req { id: string; status: string; phone: string | null; email: string | null; created_at: string }
export interface Stage { status: string; label: string; done: boolean }

/** Where a request really is, from its job. Null means the job doesn't say, so his own status stands. */
export function requestStage(r: Req, customers: Customer[], jobs: Job[], now = nowDallas()): Stage | null {
  if (r.status === "closed") return null;
  jobs = jobs.filter((j) => !j.visit_for);
  const linked = jobs.filter((j) => j.request_id === r.id);
  const who = linked[0]?.customer_id ?? findCustomer(customers, r.phone, r.email)?.id;
  if (!who) return null;
  // Work that came after they asked, even if it was added by hand and never linked.
  const mine = [...linked, ...jobs.filter((j) => j.customer_id === who && j.request_id !== r.id && !j.request_id && Date.parse(j.created_at) >= Date.parse(r.created_at))];
  const open = mine.filter((j) => j.status === "Quoted" || j.status === "Scheduled");
  const visit = (j: Job) => j.appointment_type === "estimate" && !!j.scheduled_at;
  if (open.some((j) => j.status === "Scheduled" && !visit(j))) return { status: "scheduled", label: "Job booked", done: false };
  if (open.some((j) => visit(j) && j.scheduled_at! > now)) return { status: "scheduled", label: "Visit set", done: false };
  // A new request can already carry the website's own estimate, which nobody has sent them.
  if (r.status !== "new" && open.some((j) => (j.price ?? 0) > 0)) return { status: "quoted", label: "Quoted", done: false };
  if (open.some((j) => j.visited_on || visit(j) || (r.status === "quoted" && j.price == null))) return { status: "contacted", label: "Needs your price", done: false };
  if (open.length) return null;
  if (mine.some((j) => j.status === "Completed")) return { status: "closed", label: "Job done", done: true };
  if (mine.some((j) => j.status === "Cancelled")) return { status: "closed", label: "Lost", done: true };
  return null;
}
/** Still waiting on a first reply. */
export const isNewRequest = (r: Req, customers: Customer[], jobs: Job[]) => r.status === "new" && !requestStage(r, customers, jobs);
