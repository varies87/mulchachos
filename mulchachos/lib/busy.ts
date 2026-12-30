// When a crew member can't work. Shared by his page and the admin schedule.
import { timeLabel, wallParts } from "@/lib/tracker";

export interface Busy {
  id: string; crew_id?: string; start_on: string; end_on: string | null; weekdays: number[] | null;
  start_time: string | null; end_time: string | null; note: string | null;
}
export const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
/** How long to assume a job takes when checking it against a busy time. */
const JOB_HOURS = 3;

const dow = (d: string) => new Date(d + "T12:00:00Z").getUTCDay();
const clock = (t: string) => timeLabel(`2000-01-01T${t}`);
const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const shortDay = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

export const busyOn = (list: Busy[], date: string) =>
  list.filter((b) => (b.weekdays ? date >= b.start_on && b.weekdays.includes(dow(date)) : date >= b.start_on && date <= (b.end_on ?? b.start_on)));

export const busyTime = (b: Busy) => (b.start_time && b.end_time ? `${clock(b.start_time)} to ${clock(b.end_time)}` : "all day");

/** "Every Mon, Wed" or "Jan 5 to Jan 9". */
export const busyDays = (b: Busy) =>
  b.weekdays ? `Every ${[...b.weekdays].sort().map((d) => DAYS[d]).join(", ")}` : b.end_on && b.end_on !== b.start_on ? `${shortDay(b.start_on)} to ${shortDay(b.end_on)}` : shortDay(b.start_on);

/** The blocks that get in the way of a job starting at this time. */
export function clashes(list: Busy[], at: string): Busy[] {
  const { date, time } = wallParts(at);
  const start = mins(time);
  return busyOn(list, date).filter((b) => !b.start_time || !b.end_time || (start < mins(b.end_time) && start + JOB_HOURS * 60 > mins(b.start_time)));
}
