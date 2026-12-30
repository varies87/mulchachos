import { payCrew, undoPay } from "@/app/admin/crew-actions";
import { exact, owedOn, type Labor } from "@/lib/tracker";

const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/Chicago" });

/** What he owes one person, what it's for, and the button for when it's paid. */
export default function CrewPay({ first, lines, whose }: { first: string; lines: Labor[]; whose: Record<string, string> }) {
  const open = lines.filter((l) => !l.paid_at);
  const owed = owedOn(lines);
  const lastAt = lines.map((l) => l.paid_at).filter((p): p is string => !!p).sort().at(-1);
  const last = lines.filter((l) => l.paid_at === lastAt);
  const lastSum = last.reduce((s, l) => s + Number(l.hours) * Number(l.rate), 0);
  if (open.length === 0 && !lastAt) return null;
  return (
    <div className="mt-3 rounded-lg bg-[var(--paper-deep)] p-3.5">
      {open.length > 0 && (
        <>
          <div className="flex items-center justify-between gap-3">
            <p>You owe {first} <b className="text-[var(--amber)]">{exact(owed)}</b></p>
            <form action={payCrew}>
              {open.map((l) => <input key={l.id} type="hidden" name="line" value={l.id} />)}
              <button className="rounded-lg bg-[var(--clay)] px-4 py-2.5 text-sm font-medium text-[var(--on-clay)]">I paid him</button>
            </form>
          </div>
          <details className="mt-1">
            <summary className="cursor-pointer py-1.5 text-sm text-[var(--muted)]">What it&apos;s for</summary>
            <ul className="text-sm text-[var(--ink-soft)]">
              {open.map((l) => <li key={l.id} className="flex justify-between gap-3 py-1"><span>{whose[l.job_id] ?? "Job"}{l.work_date ? " (estimate)" : ""}, {Number(l.hours)} {Number(l.hours) === 1 ? "hour" : "hours"}</span><span>{exact(Number(l.hours) * Number(l.rate))}</span></li>)}
            </ul>
          </details>
        </>
      )}
      {lastAt && (
        <form action={undoPay} className={"flex items-center justify-between gap-3 text-sm text-[var(--muted)] " + (open.length ? "mt-1" : "")}>
          {last.map((l) => <input key={l.id} type="hidden" name="line" value={l.id} />)}
          <span>Paid {exact(lastSum)} on {day(lastAt)}</span>
          <button className="min-h-11 px-1 underline underline-offset-4">Undo</button>
        </form>
      )}
    </div>
  );
}
