import { ZIP_NEIGHBORHOODS } from "@/lib/content";
import { addDays, daysBetween, greeting, isActiveQuote, nextTextDay, type Customer, type Job } from "@/lib/tracker";

// Reorder: every past mulch or rock customer with a phone number, until they've
// been texted for the coming season. People who have bought in winter come first
// while it is winter. Everyone is asked once a season.

export interface SpringPerson {
  customer: Customer;
  last: string; // most recent job date
  spent: number;
  jobs: number;
  mulch: boolean;
  winter: boolean; // has bought between November and February
  did: string; // what they got last time
  paid: number | null;
  bags: number | null; // only when last time was plainly bags of mulch
  price: number | null; // bags at today's rate
  opener: string; // the text, up to where the price goes
}

/** Bought between November and February. */
export const isWinter = (date: string | null) => !!date && [11, 12, 1, 2].includes(Number(date.slice(5, 7)));
export const isWinterBuyer = (jobs: Job[]) => jobs.some((j) => j.status === "Completed" && isWinter(j.job_date));

/** Bags on the last job, unless it also had soil, cleanup, tips or anything else mixed in. */
export function cleanBags(j: Job): number | null {
  const d = j.detail ?? "";
  if (j.material !== "Mulch" || !j.qty || j.qty < 20 || !Number.isInteger(Number(j.qty))) return null;
  if (!/mulch|cedar|hardwood/i.test(d) || /soil|compost|till|clean|plant|labor|\bhrs?\b|suppl|quoted|discount|finish|extra fee|\bor\b|\+/i.test(d)) return null;
  return Number(j.qty);
}

export interface Round { name: "spring" | "fall"; year: number; start: string; opens: string }

/** Two rounds a year. Fall runs September to November, spring the rest. */
export function roundFor(today: string): Round {
  const [y, m] = today.split("-").map(Number);
  if (m >= 9 && m <= 11) return { name: "fall", year: y, start: `${y}-09-01`, opens: `${y}-10-01` };
  const year = m === 12 ? y + 1 : y;
  // Imported customers were stamped with late December 2026 dates, so spring 2027 starts after those.
  const start = `${year - 1}-12-01`;
  return { name: "spring", year, start: start < "2026-12-29" ? "2026-12-29" : start, opens: `${year}-02-01` };
}

export function areaOf(c: Customer): string {
  const zip = c.zip ?? c.address?.match(/\b(7[56]\d{3})\b/)?.[1];
  if (zip && ZIP_NEIGHBORHOODS[zip]) return `${ZIP_NEIGHBORHOODS[zip]} (${zip})`;
  const city = c.address?.match(/,\s*([A-Za-z ]+),\s*TX\b/)?.[1]?.trim();
  if (city && city !== "Dallas") return city;
  return zip ? `Dallas (${zip})` : c.address ? "Dallas, no ZIP on file" : "No address on file";
}

function opener(c: Customer, j: Job, mulch: boolean, bags: number | null, today: string, askNow: boolean, season: string): string {
  const last = j.job_date as string;
  const month = new Date(last + "T12:00:00Z").toLocaleDateString("en-US", { month: "long", timeZone: "UTC" });
  // Older imported jobs only have a season, so stay vague about anything over a year or so ago.
  const at = daysBetween(last, today) <= 390 ? `last ${month}` : `back in ${last.slice(0, 4)}`;
  const hello = `${greeting(c.name)} this is Harrison with Preston Hollow Mulchachos.`;
  if (!mulch) return `${hello} We did your rock ${at}. How is it holding up? If you need more rock or fresh mulch, ${askNow ? "winter is a good time because we can get to you fast." : `we're booking ${season} now.`}`;
  const did = bags ? `We spread ${bags} bags of mulch for you ${at}.` : `We did your mulch ${at}.`;
  const same = bags ? "the same again" : "a fresh layer";
  return `${hello} ${did} ${askNow ? `Want ${same} now, or should I save you a spot for ${season === "fall" ? "later this fall" : "spring"}?` : `Want ${same} this ${season}?`}`;
}

export interface Reorder {
  round: Round;
  open: boolean; // the ten-a-day list has started
  best: SpringPerson[]; // everyone still to text, best customers first
  inWinter: boolean;
  winter: SpringPerson[]; // winter buyers, only while it is winter
  people: SpringPerson[]; // everyone else still to text
  texted: SpringPerson[]; // texted or skipped this season, no new job yet
  noPhone: { customer: Customer; spent: number; last: string; winter: boolean; source: string | null }[];
}

export function springList(customers: Customer[], jobs: Job[], today: string, bagRate = 8): Reorder {
  const round = roundFor(today);
  const inWinter = isWinter(today);
  const start = round.start;
  const recent = addDays(today, -90);
  const all = new Map<string, Job[]>();
  for (const j of jobs) all.set(j.customer_id, [...(all.get(j.customer_id) ?? []), j]);
  const out: Reorder = { round, open: today >= round.opens, best: [], inWinter, winter: [], people: [], texted: [], noPhone: [] };
  for (const c of customers) {
    const every = all.get(c.id) ?? [];
    const done = every.filter((j) => j.status === "Completed" && j.job_date).sort((a, b) => (b.job_date as string).localeCompare(a.job_date as string));
    if (done.length === 0) continue;
    if (c.no_texts) continue;
    const spent = done.reduce((s, j) => s + (j.price ?? 0), 0);
    const winter = isWinterBuyer(done);
    if (!c.phone) {
      out.noPhone.push({ customer: c, spent, last: done[0].job_date as string, winter, source: done[0].notes?.match(/Source: ([^.]+)\./)?.[1] ?? null });
      continue;
    }
    const mine = done.filter((j) => j.material === "Rock" || /mulch|pine bark/i.test(`${j.material} ${j.detail}`));
    if (mine.length === 0) continue;
    // Already in motion, or we were just there.
    if (every.some((j) => j.status === "Scheduled" || isActiveQuote(j, today)) || (done[0].job_date as string) >= recent) continue;
    const lastMulch = mine.find((j) => j.material !== "Rock");
    const ref = lastMulch ?? mine[0];
    const bags = cleanBags(ref);
    const p: SpringPerson = {
      customer: c, last: ref.job_date as string, spent, jobs: done.length, mulch: !!lastMulch, winter,
      did: ref.detail || ref.material || "", paid: ref.price, bags, price: bags ? Math.round(bags * bagRate) : null,
      opener: opener(c, ref, !!lastMulch, bags, today, winter && inWinter, round.name),
    };
    if (c.last_annual_checkin && c.last_annual_checkin >= start) out.texted.push(p);
    else if ((nextTextDay(c, today) ?? "9") > today) continue; // had a text lately, or four this year
    else if (winter && inWinter) out.winter.push(p);
    else out.people.push(p);
  }
  const best = (a: SpringPerson, b: SpringPerson) => b.jobs - a.jobs || b.spent - a.spent;
  out.winter.sort(best);
  out.people.sort(best);
  out.texted.sort(best);
  out.best = [...out.winter, ...out.people].sort(best);
  out.noPhone.sort((a, b) => b.spent - a.spent);
  return out;
}
