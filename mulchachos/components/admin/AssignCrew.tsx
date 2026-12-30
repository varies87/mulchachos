import Link from "next/link";
import { assignCrew } from "@/app/admin/crew-actions";
import { hidesDetail, type CrewMember } from "@/lib/crew";
import { dayLabel, smsHref, timeLabel, todayDallas, wallParts, type Customer, type Job } from "@/lib/tracker";

/** Pick who sees this job on their phone, and what to tell them. */
export default function AssignCrew({ job, cu, crew, on, notified }: { job: Job; cu?: Customer; crew: CrewMember[]; on: string[]; notified: string[] }) {
  const team = crew.filter((c) => on.includes(c.id)).map((c) => ({ ...c, first: c.name.split(/\s+/)[0] }));
  const names = team.map((c) => c.first);
  const at = job.scheduled_at;
  const ahead = !!at && wallParts(at).date >= todayDallas();
  const heard = team.filter((c) => notified.includes(c.id)).map((c) => c.first);
  const day = at ? dayLabel(wallParts(at).date) : "";
  const text = (first: string) =>
    `Hey ${first}, you've got a job ${/^To/.test(day) ? day.toLowerCase() : day} at ${at ? timeLabel(at) : ""}: ${[cu?.address, job.material?.includes("$") ? null : job.material?.toLowerCase()].filter(Boolean).join(", ")}. It's in your Mulchachos app. Can you make it?`;
  return (
    <>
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
    {ahead && team.length > 0 && (
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {team.map((c) => c.phone && (
          <a key={c.id} href={smsHref(c.phone, text(c.first)) ?? undefined} className={"rounded-lg border px-3.5 py-2.5 text-sm " + (notified.includes(c.id) ? "border-[var(--line-strong)]" : "border-[var(--amber)] text-[var(--amber)]")}>
            Text {c.first} about this job
          </a>
        ))}
        <p className="w-full text-xs text-[var(--muted)]">
          {heard.length === team.length ? `${heard.join(" and ")} ${heard.length === 1 ? "gets" : "get"} a notification when this job changes.` : `${team.filter((c) => !notified.includes(c.id)).map((c) => c.first).join(" and ")} won't get a notification, so send a text.`}
        </p>
      </div>
    )}
    </>
  );
}
