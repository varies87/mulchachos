"use client";

import { useState } from "react";
import { addDays, dayLabel, timeLabel, wallParts } from "@/lib/tracker";
import { busyDays, busyOn, busyTime, clashes, type Busy } from "@/lib/busy";
import type { CrewJobView } from "@/lib/crew";
import CrewJob from "./CrewJob";
import BlockTime, { RemoveBusy } from "./BlockTime";

const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { ...o, timeZone: "UTC" });
const nav = "flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-[var(--line)] px-3";
const dayOf = (j: CrewJobView) => wallParts(j.at).date;

/** His version of Harrison's schedule: a week at a time, with his jobs and the time he can't work. */
export default function CrewSchedule({ crewKey, me, jobs, rate, owed, busy, today }: { crewKey: string; me: string; jobs: CrewJobView[]; rate: number; owed: number; busy: Busy[]; today: string }) {
  const [day, setDay] = useState(today);
  const week = Array.from({ length: 7 }, (_, i) => addDays(addDays(day, -new Date(day + "T12:00:00Z").getUTCDay()), i));
  const on = (d: string) => jobs.filter((j) => dayOf(j) === d);
  const late = jobs.filter((j) => !j.report && dayOf(j) < today);
  const here = on(day);
  const off = busyOn(busy, day);
  const next = jobs.filter((j) => dayOf(j) > day && dayOf(j) >= today && !j.report).slice(0, 8);

  return (
    <>
      {late.filter((j) => dayOf(j) !== day).length > 0 && (
        <section className="mt-7">
          <h2 className="mb-3">{late.some((j) => j.kind === "job") ? "Still need your hours" : "Still need your notes"}</h2>
          <div className="space-y-3">{late.filter((j) => dayOf(j) !== day).map((j) => <CrewJob key={j.id} job={j} crewKey={crewKey} me={me} rate={rate} owed={owed} when={dayLabel(dayOf(j), today)} canFinish />)}</div>
        </section>
      )}

      <div className="mt-7 flex items-center justify-between gap-3">
        <h2 className="text-lg">{fmt(day, { month: "long" })}</h2>
        <div className="flex gap-2 text-sm">
          <button type="button" onClick={() => setDay(addDays(day, -7))} aria-label="Previous week" className={nav}>←</button>
          <button type="button" onClick={() => setDay(today)} className={nav}>Today</button>
          <button type="button" onClick={() => setDay(addDays(day, 7))} aria-label="Next week" className={nav}>→</button>
        </div>
      </div>
      <p className="mt-2 flex items-center gap-4 text-xs text-[var(--muted)]">
        <span className="flex items-center gap-1.5"><i className="inline-block h-2.5 w-2.5 rounded-full bg-[var(--clay)]" /> Job</span>
        <span className="flex items-center gap-1.5"><i className="inline-block h-2.5 w-2.5 rounded-full bg-[var(--amber)]" /> Estimate</span>
        <span className="flex items-center gap-1.5"><i className="inline-block h-2.5 w-2.5 rounded-full border-2 border-[var(--muted)]" /> You&apos;re busy</span>
      </p>
      <div className="mt-3 grid grid-cols-7 gap-1.5">
        {week.map((d) => {
          const sel = d === day;
          const job = on(d).some((j) => j.kind === "job");
          const est = on(d).some((j) => j.kind === "estimate");
          const out = busyOn(busy, d).length > 0;
          return (
            <button key={d} type="button" aria-pressed={sel} aria-label={`${fmt(d, { weekday: "long", month: "long", day: "numeric" })}${job ? ", job" : ""}${est ? ", estimate" : ""}${out ? ", busy" : ""}`} onClick={() => setDay(d)}
              className={"flex flex-col items-center rounded-xl border px-1 py-2.5 " + (sel ? "border-[var(--clay)] bg-[var(--clay)] text-[var(--on-clay)]" : d === today ? "border-[var(--clay)]" : "border-[var(--line)] bg-[var(--paper-warm)]")}>
              <span className="text-[10px] uppercase tracking-wider opacity-80">{fmt(d, { weekday: "short" })}</span>
              <span className="mt-0.5 text-lg font-semibold">{Number(d.slice(8))}</span>
              <span className="mt-1 flex h-2 items-center gap-1">
                {job && <i className={"inline-block h-2 w-2 rounded-full " + (sel ? "bg-[var(--on-clay)]" : "bg-[var(--clay)]")} />}
                {est && <i className="inline-block h-2 w-2 rounded-full bg-[var(--amber)]" />}
                {out && <i className={"inline-block h-2 w-2 rounded-full border-2 " + (sel ? "border-[var(--on-clay)]" : "border-[var(--muted)]")} />}
              </span>
            </button>
          );
        })}
      </div>

      <section className="mt-7">
        <h2 className="text-lg">{fmt(day, { weekday: "long", month: "long", day: "numeric" })}{day === today && <span className="ml-2 text-xs font-normal text-[var(--muted)]">Today</span>}</h2>
        <div className="mt-3 space-y-3">
          {here.map((j) => (
            <div key={j.id}>
              <CrewJob job={j} crewKey={crewKey} me={me} rate={rate} owed={owed} canFinish={day <= today} isToday={day === today} />
              {!j.report && day >= today && j.answer !== "out" && clashes(busy, j.at).length > 0 && (
                <p className="mt-2 text-sm text-[var(--amber)]">You blocked off this time. If you can&apos;t do it, tap Can&apos;t make it.</p>
              )}
            </div>
          ))}
          {off.map((b) => (
            <div key={b.id} className="flex items-center justify-between gap-3 rounded-xl border border-l-4 border-[var(--line)] border-l-[var(--muted)] p-4">
              <div>
                <p className="font-medium">Busy {busyTime(b)}</p>
                <p className="text-sm text-[var(--muted)]">{[b.note, b.weekdays || b.end_on !== b.start_on ? busyDays(b) : null].filter(Boolean).join(" · ")}</p>
              </div>
              <RemoveBusy crewKey={crewKey} block={b} />
            </div>
          ))}
          {here.length === 0 && off.length === 0 && <p className="rounded-xl border border-dashed border-[var(--line-strong)] p-6 text-center text-[var(--muted)]">Nothing booked.</p>}
        </div>
        {day >= today && <BlockTime key={day} crewKey={crewKey} day={day} jobs={jobs} />}
      </section>

      {next.length > 0 && (
        <section className="mt-9">
          <h2 className="text-lg">Coming up</h2>
          <ul className="mt-3 space-y-2">
            {next.map((j) => (
              <li key={j.id}>
                <button type="button" onClick={() => { setDay(dayOf(j)); window.scrollTo({ top: 0 }); }} className="flex w-full items-center gap-3 rounded-xl border border-[var(--line)] px-4 py-3.5 text-left">
                  <i className={"inline-block h-2.5 w-2.5 shrink-0 rounded-full " + (j.kind === "estimate" ? "bg-[var(--amber)]" : "bg-[var(--clay)]")} />
                  <span className="min-w-0 flex-1 truncate">{j.customer}{j.kind === "estimate" && <span className="text-[var(--muted)]"> · Estimate</span>}</span>
                  <span className="shrink-0 text-xs text-[var(--muted)]">{dayLabel(dayOf(j), today)} · {timeLabel(j.at)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
