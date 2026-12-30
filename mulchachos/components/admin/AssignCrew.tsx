import Link from "next/link";
import { assignCrew } from "@/app/admin/crew-actions";
import { hidesDetail, type CrewMember } from "@/lib/crew";
import type { Job } from "@/lib/tracker";

/** Pick who sees this job on their phone, and what to tell them. */
export default function AssignCrew({ job, crew, on }: { job: Job; crew: CrewMember[]; on: string[] }) {
  const names = crew.filter((c) => on.includes(c.id)).map((c) => c.name.split(/\s+/)[0]);
  return (
    <details className="mt-3">
      <summary className="cursor-pointer text-sm text-[var(--clay)]">{names.length ? `Crew: ${names.join(", ")}` : "Pick the crew"}</summary>
      {crew.length === 0 ? (
        <p className="mt-2 text-sm text-[var(--muted)]">Nobody yet. <Link href="/admin/crew" className="underline underline-offset-4">Add your crew</Link></p>
      ) : (
        <form action={assignCrew} className="mt-3 grid gap-3">
          <input type="hidden" name="job_id" value={job.id} />
          <div className="flex flex-wrap gap-2">
            {crew.map((c) => (
              <label key={c.id} className="flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--line-strong)] px-3.5 py-2.5 text-sm has-checked:border-[var(--clay)] has-checked:bg-[var(--paper-deep)]">
                <input type="hidden" name="offered" value={c.id} />
                <input type="checkbox" name="crew" value={c.id} defaultChecked={on.includes(c.id)} />
                {c.name}
              </label>
            ))}
          </div>
          <textarea name="crew_note" rows={2} defaultValue={job.crew_note ?? ""} placeholder="Note for the crew (gate code, where to dump it)" className="w-full rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3 py-2.5 text-sm" />
          <p className="text-xs text-[var(--muted)]">
            They see the time, address, phone, material and this note. Never the price.
            {hidesDetail(job.detail) && " Your details have a price in them, so those stay hidden. Put the amount in the note."}
          </p>
          <button className="justify-self-start rounded-lg bg-[var(--clay)] px-5 py-3 text-sm font-medium text-white">Save crew</button>
        </form>
      )}
    </details>
  );
}
