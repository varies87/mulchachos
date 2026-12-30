"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { addBusy, removeBusy, type BlockInput } from "@/app/crew/actions";
import { DAYS, busyDays, clashes, type Busy } from "@/lib/busy";
import { timeLabel, wallParts } from "@/lib/tracker";
import type { CrewJobView } from "@/lib/crew";

const input = "mt-1 block min-h-12 w-full min-w-0 appearance-none rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3 py-2.5 text-base focus:border-[var(--clay)] focus:outline-none";
const seg = (on: boolean) => "min-h-11 flex-1 rounded-md px-3 text-[15px] " + (on ? "bg-[var(--clay)] font-semibold text-[var(--on-clay)]" : "text-[var(--ink-soft)]");
const label = "block text-sm text-[var(--ink-soft)]";

/** Lets him mark a day, a stretch of days, or a weekly time he can't work. */
export default function BlockTime({ crewKey, day, jobs }: { crewKey: string; day: string; jobs: CrewJobView[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState<BlockInput>({ weekly: false, days: [new Date(day + "T12:00:00Z").getUTCDay()], from: day, to: day, allDay: true, start: "08:00", end: "15:00", note: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const set = (p: Partial<BlockInput>) => { setF({ ...f, ...p }); setErr(""); };

  const draft: Busy = { id: "new", start_on: f.from, end_on: f.weekly ? null : f.to, weekdays: f.weekly ? f.days : null, start_time: f.allDay ? null : f.start, end_time: f.allDay ? null : f.end, note: null };
  const hits = jobs.filter((j) => !j.report && wallParts(j.at).date >= day && clashes([draft], j.at).length > 0);

  async function save() {
    setBusy(true);
    try {
      const problem = await addBusy(crewKey, f);
      if (problem) setErr(problem);
      else { setOpen(false); router.refresh(); }
    } catch { setErr("That didn't save. Check your signal and try again."); }
    setBusy(false);
  }

  if (!open) return <button type="button" onClick={() => setOpen(true)} className="mt-3 min-h-12 w-full rounded-xl border border-[var(--line)] px-4 py-3.5 text-left font-medium">+ Block off time you&apos;re busy</button>;
  return (
    <div className="mt-3 space-y-4 rounded-xl border border-[var(--line)] p-4">
      <p className="font-semibold">When are you busy?</p>
      <div className="flex rounded-lg bg-[var(--paper-deep)] p-1">
        <button type="button" aria-pressed={!f.weekly} onClick={() => set({ weekly: false })} className={seg(!f.weekly)}>One time</button>
        <button type="button" aria-pressed={f.weekly} onClick={() => set({ weekly: true })} className={seg(f.weekly)}>Every week</button>
      </div>
      {f.weekly ? (
        <div className="grid grid-cols-7 gap-1.5">
          {DAYS.map((d, i) => {
            const on = f.days.includes(i);
            return <button key={d} type="button" aria-pressed={on} onClick={() => set({ days: on ? f.days.filter((x) => x !== i) : [...f.days, i] })} className={"min-h-11 rounded-lg border text-sm " + (on ? "border-[var(--clay)] bg-[var(--clay)] font-semibold text-[var(--on-clay)]" : "border-[var(--line)]")}>{d}</button>;
          })}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <label className={label}>First day<input type="date" value={f.from} onChange={(e) => set({ from: e.target.value, to: e.target.value > f.to ? e.target.value : f.to })} className={input} /></label>
          <label className={label}>Last day<input type="date" value={f.to} min={f.from} onChange={(e) => set({ to: e.target.value })} className={input} /></label>
        </div>
      )}
      <div className="flex rounded-lg bg-[var(--paper-deep)] p-1">
        <button type="button" aria-pressed={f.allDay} onClick={() => set({ allDay: true })} className={seg(f.allDay)}>All day</button>
        <button type="button" aria-pressed={!f.allDay} onClick={() => set({ allDay: false })} className={seg(!f.allDay)}>Certain hours</button>
      </div>
      {!f.allDay && (
        <div className="grid grid-cols-2 gap-3">
          <label className={label}>From<input type="time" value={f.start} onChange={(e) => set({ start: e.target.value })} className={input} /></label>
          <label className={label}>To<input type="time" value={f.end} onChange={(e) => set({ end: e.target.value })} className={input} /></label>
        </div>
      )}
      <label className={label}>What for? (optional, Harrison sees this)<input value={f.note} maxLength={80} onChange={(e) => set({ note: e.target.value })} placeholder="Class, practice, out of town" className={input} /></label>
      {hits.length > 0 && <p className="text-sm text-[var(--amber)]">You already have a job then: {hits.slice(0, 3).map((j) => `${j.customer}, ${busyDays({ ...draft, weekdays: null, start_on: wallParts(j.at).date, end_on: null })} at ${timeLabel(j.at)}`).join("; ")}. Blocking the time won&apos;t take you off it, so tap Can&apos;t make it on that job too.</p>}
      {err && <p role="alert" className="text-[var(--danger)]">{err}</p>}
      <div className="flex gap-3">
        <button type="button" disabled={busy} onClick={save} className="min-h-12 flex-1 rounded-lg bg-[var(--clay)] px-5 font-semibold text-white disabled:opacity-60">{busy ? "Saving…" : "Block it off"}</button>
        <button type="button" disabled={busy} onClick={() => { setOpen(false); setErr(""); }} className="min-h-12 px-3 text-[var(--ink-soft)]">Cancel</button>
      </div>
    </div>
  );
}

export function RemoveBusy({ crewKey, block }: { crewKey: string; block: Busy }) {
  const router = useRouter();
  const [state, setState] = useState<"" | "busy" | "sure" | "failed">("");
  // A weekly block or a stretch of days goes away all at once, so ask first.
  const many = !!block.weekdays || block.end_on !== block.start_on;
  async function go() {
    if (many && state !== "sure") { setState("sure"); return; }
    setState("busy");
    try { if (await removeBusy(crewKey, block.id)) router.refresh(); else setState("failed"); } catch { setState("failed"); }
  }
  return <button type="button" disabled={state === "busy"} onClick={go} className="min-h-11 shrink-0 rounded-lg border border-[var(--line-strong)] px-3.5 text-sm">{state === "sure" ? "Remove all of them?" : state === "failed" ? "Try again" : "Remove"}</button>;
}
