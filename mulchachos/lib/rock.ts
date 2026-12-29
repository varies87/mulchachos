import { addDays, daysBetween, greeting, nextTextDay, type Customer, type Job } from "@/lib/tracker";

// Mulch customers most likely to want rock. Nearly nobody who buys mulch has been
// asked, and rock jobs are worth about four times as much.

export interface RockPerson { customer: Customer; score: number; why: string[]; spent: number; last: string; text: string }

/** ZIPs where a house has been worth the most, mainly because of rock. */
const ROCK_ZIPS = ["75230", "75225", "75205", "75214", "75254"];
const LIST = 25;
const REST_DAYS = 45; // leave people alone right after a job

const miles = (a: Customer, b: Customer) => {
  const k = Math.PI / 180;
  const x = (b.lng! - a.lng!) * k * Math.cos(a.lat! * k), y = (b.lat! - a.lat!) * k;
  return Math.hypot(x, y) * 3958.8;
};

export function rockList(customers: Customer[], jobs: Job[], today: string): { ask: RockPerson[]; asked: RockPerson[] } {
  const all = new Map<string, Job[]>();
  for (const j of jobs) all.set(j.customer_id, [...(all.get(j.customer_id) ?? []), j]);
  const rockHouses = customers.filter((c) => c.lat != null && c.lng != null && all.get(c.id)?.some((j) => j.material === "Rock" && j.status === "Completed"));
  const ask: RockPerson[] = [], asked: RockPerson[] = [];
  for (const c of customers) {
    const every = all.get(c.id) ?? [];
    const done = every.filter((j) => j.status === "Completed" && j.job_date).sort((a, b) => (b.job_date as string).localeCompare(a.job_date as string));
    if (!c.phone || c.no_texts || !done.some((j) => j.material === "Mulch") || every.some((j) => j.material === "Rock")) continue;
    const last = done[0].job_date as string;
    const spent = done.reduce((s, j) => s + (j.price ?? 0), 0);
    const orders = new Set(done.map((j) => j.job_date)).size;
    const biggest = Math.max(0, ...done.map((j) => j.price ?? 0));
    const near = c.lat == null || c.lng == null ? 0 : rockHouses.filter((r) => miles(c, r) < 0.25).length;
    const why: string[] = [];
    let score = last >= addDays(today, -365) ? 1 : 0;
    if (c.zip && ROCK_ZIPS.includes(c.zip)) { score += 3; why.push("rock area"); }
    if (biggest >= 400) { score += 2; why.push("big mulch job"); }
    if (orders > 1) { score += 2; why.push(`${orders} orders`); }
    if (near) { score += 1; why.push("rock job nearby"); }
    if (c.left_review) { score += 1; why.push("left a review"); }
    const when = daysBetween(last, today) <= 390 ? `last ${new Date(last + "T12:00:00Z").toLocaleDateString("en-US", { month: "long", timeZone: "UTC" })}` : `back in ${last.slice(0, 4)}`;
    const p: RockPerson = {
      customer: c, score, why, spent, last,
      text: `${greeting(c.name)} this is Harrison with Preston Hollow Mulchachos. We did your mulch ${when}. Do you have any spots where the mulch washes out or grass won't grow? Rock works well there and stays put. ${near ? "We've done some close to you, and I'd" : "I'd"} be glad to come take a look and give you a free estimate.`,
    };
    if (c.rock_asked_on && c.rock_asked_on > addDays(today, -365)) { asked.push(p); continue; }
    // Not right after a job, not while something is open or owed, and never past the texting limit.
    if (score < 3 || last > addDays(today, -REST_DAYS) || every.some((j) => j.status === "Scheduled" || j.status === "Quoted" || (j.status === "Completed" && !j.paid))) continue;
    if (nextTextDay(c, today) !== today) continue;
    ask.push(p);
  }
  const best = (a: RockPerson, b: RockPerson) => b.score - a.score || b.spent - a.spent;
  return { ask: ask.sort(best).slice(0, LIST), asked: asked.sort((a, b) => (b.customer.rock_asked_on ?? "").localeCompare(a.customer.rock_asked_on ?? "")) };
}
