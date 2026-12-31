// Crew links: types shared by the worker's page and the admin side.

export interface CrewMember {
  id: string; name: string; phone: string | null; key: string; active: boolean;
  opened_at: string | null; installed_at: string | null;
}
export interface JobCrew { job_id: string; crew_id: string; answer?: "in" | "out" | null }
export interface ClockRow { job_id: string; crew_id: string; in_at: string; out_at: string | null }
export interface CrewState { answer: "in" | "out" | null; clockIn: string | null; seconds: number }

/** One worker's answer and clock on one job. */
export const crewState = (row: JobCrew, clock: ClockRow[]): CrewState => {
  const mine = clock.filter((c) => c.job_id === row.job_id && c.crew_id === row.crew_id);
  return {
    answer: row.answer ?? null, clockIn: mine.find((c) => !c.out_at)?.in_at ?? null,
    seconds: mine.reduce((s, c) => s + (c.out_at ? (Date.parse(c.out_at) - Date.parse(c.in_at)) / 1000 : 0), 0),
  };
};
/** "4 hr 12 min" */
export const worked = (seconds: number) => {
  const m = Math.max(0, Math.floor(seconds / 60));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} hr${m % 60 ? ` ${m % 60} min` : ""}`;
};
export const clockTime = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/Chicago" });
/** Clock time as hours to the nearest quarter, to fill in the form. */
export const quarterHours = (seconds: number) => Math.max(0.25, Math.round(seconds / 900) / 4);
export interface CrewReport {
  id: string; job_id: string; crew_id: string; hours: number; amount: number | null;
  unit: "bags" | "yards" | null; note: string | null; clock_hours: number | null; visit: boolean; sent_at: string; approved_at: string | null;
}
export interface CrewPhoto { id: string; job_id: string; crew_id: string; path: string; uploaded: boolean; visit: boolean }

/** One job as the worker's link returns it. No prices exist here. */
export interface CrewJobView {
  id: string; kind: "job" | "estimate"; at: string; customer: string; phone: string | null; address: string | null;
  material: string | null; detail: string | null; note: string | null; photos: number;
  answer: "in" | "out" | null; clock_in: string | null; clock_seconds: number;
  report: { hours: number; amount: number | null; unit: "bags" | "yards" | null; note: string | null; approved: boolean; pay: number | null; paid: boolean } | null;
}
export interface CrewHome { name: string; rate: number; owed: number; jobs: CrewJobView[] }

/** The crew link hides a detail with a price in it. */
export const hidesDetail = (s: string | null) => !!s?.includes("$");
/** What the crew sent that Harrison hasn't checked yet, in one line per job. */
export const crewSaid = (reports: CrewReport[], jobId: string, name: (id: string) => string) =>
  reports.filter((r) => r.job_id === jobId).map((r) => `${name(r.crew_id)}'s ${r.visit ? "visit" : "job"} report: ${[r.amount != null ? `${Number(r.amount)} ${r.unit}` : "", `${Number(r.hours)} hr`, r.note ?? ""].filter(Boolean).join(", ")}`.replace(/\s+/g, " ").slice(0, 900)).join(" / ");
