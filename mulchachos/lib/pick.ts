import type { Customer, Job } from "@/lib/tracker";

// Finds the customers a note is about, so Claude reads a few records and not
// all of them. That is most of what a request costs.

const SKIP = new Set(
  ("the and for with that this from what who whose when where which why how much many did does was were are has have had can could should would you tell show list give get got find about last time next week month year today tomorrow yesterday " +
    "job jobs customer customers client clients people person mulch rock rocks bag bags yard yards price prices paid pay owe owes charge charged quote quotes quoted money made make most best worst biggest text call phone number address " +
    "street lane drive road avenue circle court place dallas texas him her his hers they them their not any all our out into over more than spring summer fall winter venmo zelle check cash card done finished completed scheduled hours worked add new")
    .split(" "),
);
const words = (s: string | null | undefined): string[] => (s ?? "").toLowerCase().replace(/['’]s\b/g, "").match(/[a-z0-9]{3,}/g) ?? [];

/** Spelled the same, or one slip apart (two in a long name). Voice gets names slightly wrong. */
function near(a: string, b: string): boolean {
  if (a === b) return true;
  const max = Math.min(a.length, b.length) >= 7 ? 2 : Math.min(a.length, b.length) >= 4 ? 1 : 0;
  if (max === 0 || Math.abs(a.length - b.length) > max || /\d/.test(a + b)) return false;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length] <= max;
}

/** Best matches first. `wide` also looks inside job details and notes, for questions like "who got cedar". */
export function pickCustomers(note: string, customers: Customer[], jobs: Job[], wide = false): Customer[] {
  const asked = [...new Set(words(note))].filter((w) => !SKIP.has(w) && !/^20\d\d$/.test(w)); // a year is not a name
  if (asked.length === 0) return [];
  const detail = new Map<string, string[]>();
  if (wide) for (const j of jobs) detail.set(j.customer_id, [...(detail.get(j.customer_id) ?? []), ...words(j.detail)]);
  return customers
    .map((c) => {
      const name = words(c.name);
      const place = words(c.address);
      const tail = (c.phone ?? "").replace(/\D/g, "").slice(-4);
      const more = wide ? new Set([...(detail.get(c.id) ?? []), ...words(c.notes), ...words(c.preferences), ...words(c.future_projects), ...words(c.lead_source)]) : null;
      let score = 0;
      for (const w of asked) {
        if (name.includes(w)) score += 5;
        else if (place.includes(w) || (tail && w === tail)) score += 4;
        else if (name.some((n) => near(w, n))) score += 3;
        else if (more?.has(w)) score += 1;
      }
      return { c, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.c);
}
