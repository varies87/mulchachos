// Crew links: types shared by the worker's page and the admin side.

export interface CrewMember {
  id: string; name: string; phone: string | null; key: string; active: boolean;
  opened_at: string | null; installed_at: string | null;
}
export interface JobCrew { job_id: string; crew_id: string }
export interface CrewReport {
  id: string; job_id: string; crew_id: string; hours: number; amount: number | null;
  unit: "bags" | "yards" | null; note: string | null; sent_at: string; approved_at: string | null;
}
export interface CrewPhoto { id: string; job_id: string; crew_id: string; path: string; uploaded: boolean }

/** One job as the worker's link returns it. No prices exist here. */
export interface CrewJobView {
  id: string; at: string; customer: string; phone: string | null; address: string | null;
  material: string | null; detail: string | null; note: string | null; photos: number;
  report: { hours: number; amount: number | null; unit: "bags" | "yards" | null; note: string | null; approved: boolean } | null;
}
export interface CrewHome { name: string; jobs: CrewJobView[] }

/** The crew link hides a detail with a price in it. */
export const hidesDetail = (s: string | null) => !!s?.includes("$");
