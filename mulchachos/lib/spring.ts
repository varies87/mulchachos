import { ZIP_NEIGHBORHOODS } from "@/lib/content";
import { greeting, type Customer, type Job } from "@/lib/tracker";

// The spring outreach list: every past mulch or rock customer with a phone
// number, grouped by area, until they've been texted for the coming season.

export interface SpringPerson {
  customer: Customer;
  last: string; // most recent job date
  spent: number;
  jobs: number;
  mulch: boolean;
  message: string;
}

/** The spring we're heading into: from September on, that's next year's. */
export function springYear(today: string): number {
  const [y, m] = today.split("-").map(Number);
  return m >= 9 ? y + 1 : y;
}

export function areaOf(c: Customer): string {
  const zip = c.zip ?? c.address?.match(/\b(7[56]\d{3})\b/)?.[1];
  if (zip && ZIP_NEIGHBORHOODS[zip]) return `${ZIP_NEIGHBORHOODS[zip]} (${zip})`;
  const city = c.address?.match(/,\s*([A-Za-z ]+),\s*TX\b/)?.[1]?.trim();
  if (city && city !== "Dallas") return city;
  return zip ? `Dallas (${zip})` : c.address ? "Dallas, no ZIP on file" : "No address on file";
}

function message(c: Customer, last: string, mulch: boolean, year: number): string {
  const month = new Date(last + "T12:00:00Z").toLocaleDateString("en-US", { month: "long", timeZone: "UTC" });
  // Older imported jobs only have a season, so stay vague about anything before last year.
  const y = Number(last.slice(0, 4));
  const at = y === year - 1 ? `last ${month}` : `back in ${y}`;
  const hello = `${greeting(c.name)} this is Harrison with Preston Hollow Mulchachos.`;
  return mulch
    ? `${hello} We did your mulch ${at}, and spring is a good time for a fresh layer. Want me to get you on the schedule?`
    : `${hello} We did your rock ${at}. How is it holding up? We're booking spring mulch and rock now if you need anything.`;
}

export function springList(customers: Customer[], jobs: Job[], today: string): { year: number; people: SpringPerson[]; texted: number; noPhone: number } {
  const year = springYear(today);
  // Imported customers were stamped with 2026 dates, so the season starts after those.
  const start = `${year - 1}-12-29`;
  const byCustomer = new Map<string, Job[]>();
  for (const j of jobs) {
    if (j.status !== "Completed" || !j.job_date || (j.material !== "Rock" && !/mulch/i.test(j.material ?? ""))) continue;
    byCustomer.set(j.customer_id, [...(byCustomer.get(j.customer_id) ?? []), j]);
  }
  const people: SpringPerson[] = [];
  let texted = 0;
  let noPhone = 0;
  for (const c of customers) {
    const mine = byCustomer.get(c.id);
    if (!mine) continue;
    if (c.last_annual_checkin && c.last_annual_checkin >= start) { texted++; continue; }
    if (!c.phone) { noPhone++; continue; }
    const newest = [...mine].sort((a, b) => (b.job_date as string).localeCompare(a.job_date as string));
    const lastMulch = newest.find((j) => j.material !== "Rock");
    const ref = lastMulch ?? newest[0];
    people.push({
      customer: c,
      last: ref.job_date as string,
      spent: mine.reduce((s, j) => s + (j.price ?? 0), 0),
      jobs: mine.length,
      mulch: !!lastMulch,
      message: message(c, ref.job_date as string, !!lastMulch, year),
    });
  }
  people.sort((a, b) => b.jobs - a.jobs || b.spent - a.spent);
  return { year, people, texted, noPhone };
}
