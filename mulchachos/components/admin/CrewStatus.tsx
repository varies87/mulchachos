import { clockTime, worked, type CrewState } from "@/lib/crew";

/** Where each guy stands on a job: in, out, on the clock, or no answer. */
export default function CrewStatus({ team }: { team: { first: string; state?: CrewState }[] }) {
  if (team.length === 0) return null;
  return (
    <ul className="mt-1.5 text-sm">
      {team.map(({ first, state: s }) => (
        <li key={first} className={s?.clockIn || (s?.answer === "in" && !s.seconds) ? "text-[var(--success)]" : s?.answer === "out" ? "text-[var(--danger)]" : s?.seconds ? "text-[var(--ink-soft)]" : "text-[var(--muted)]"}>
          {s?.clockIn ? `${first} is on the clock since ${clockTime(s.clockIn)}` : s?.seconds ? `${first} worked ${worked(s.seconds)}` : s?.answer === "out" ? `${first} can't make it` : s?.answer === "in" ? `${first} is in` : `${first} hasn't answered`}
        </li>
      ))}
    </ul>
  );
}
