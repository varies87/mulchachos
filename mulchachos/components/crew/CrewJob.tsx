"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { answerJob, clock, sendReport } from "@/app/crew/actions";
import { supabaseBrowser } from "@/lib/supabase-browser";
import { greeting, mapsHref, exact, smsHref, timeLabel } from "@/lib/tracker";
import { shrink } from "@/lib/shrink";
import { clockTime, quarterHours, worked, type CrewJobView } from "@/lib/crew";

const field = "w-full rounded-xl border border-[var(--line-strong)] bg-[var(--paper)] px-3.5 py-3 text-base focus:border-[var(--clay)] focus:outline-none";
const side = "flex min-h-12 items-center justify-center rounded-xl border border-[var(--line-strong)] px-3 py-3 text-center text-[15px]";

export default function CrewJob({ job, crewKey, me, rate, owed, when, canFinish, isToday }: {
  job: CrewJobView; crewKey: string; me: string; rate: number; owed: number; when?: string; canFinish?: boolean; isToday?: boolean;
}) {
  const router = useRouter();
  const picker = useRef<HTMLInputElement>(null);
  const r = job.report;
  const est = job.kind === "estimate"; // a visit: no clock, no hours, always pays one hour
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({
    hours: r ? String(r.hours) : "", amount: r?.amount != null ? String(r.amount) : "",
    unit: r?.unit ?? (/rock|gravel|granite|pebble|soil/i.test(job.material ?? "") ? "yards" : "bags"), note: r?.note ?? "",
  });
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [now, setNow] = useState<number | null>(null); // only on the phone, so the first paint matches the server
  useEffect(() => {
    if (!job.clock_in) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 20000);
    return () => clearInterval(t);
  }, [job.clock_in]);
  const hrs = est ? 1 : Number(f.hours);
  const making = hrs > 0 && hrs <= 24 ? hrs * rate : 0;
  const running = job.clock_in && now ? Math.max(0, (now - Date.parse(job.clock_in)) / 1000) : 0;
  const clocked = job.clock_seconds + running;

  async function punch(start: boolean) {
    setErr("");
    setBusy(start ? "Clocking in…" : "Clocking out…");
    try {
      const problem = await clock(crewKey, job.id, start);
      if (problem) setErr(problem);
      else {
        if (!start) { setF((x) => ({ ...x, hours: String(quarterHours(clocked)) })); setOpen(true); }
        router.refresh();
      }
    } catch { setErr("That didn't go through. Check your signal and try again."); }
    setBusy("");
  }
  async function answer(yes: boolean) {
    setErr("");
    setBusy(yes ? "in" : "out");
    try { if (!(await answerJob(crewKey, job.id, yes))) setErr("That didn't send. Check your signal and try again."); else router.refresh(); }
    catch { setErr("That didn't send. Check your signal and try again."); }
    setBusy("");
  }

  // Photos go first. Once the hours are in, this card moves to Done and its picked photos are gone.
  async function send() {
    setErr("");
    if (est && !f.note.trim() && files.length === 0 && !job.photos) { setErr("Add your measurements or a photo."); return; }
    if (!est && !(Number(f.hours) > 0 && Number(f.hours) <= 24)) { setErr("Put in your hours, like 3 or 4.5."); return; }
    const sb = supabaseBrowser();
    const left: File[] = [];
    for (const [i, file] of files.entries()) {
      setBusy(`Photo ${i + 1} of ${files.length}…`);
      try {
        const blob = await shrink(file);
        const { data: path } = await sb.rpc("crew_photo_slot", { k: crewKey, p_job: job.id });
        if (!path) throw new Error("no room");
        const { error } = await sb.storage.from("job-photos").upload(path, blob, { contentType: "image/jpeg" });
        if (error) throw error;
        await sb.rpc("crew_photo_done", { k: crewKey, p_path: path });
      } catch { left.push(file); }
    }
    setFiles(left);
    if (left.length) {
      setErr(`${left.length === 1 ? "A photo" : `${left.length} photos`} didn't upload, so nothing was submitted yet. Try again, or take ${left.length === 1 ? "it" : "them"} off and submit.`);
      setBusy("");
      return;
    }
    setBusy("Sending…");
    try {
      const problem = await sendReport(crewKey, job.id, f, est);
      if (problem) setErr(problem);
      else { setOpen(false); router.refresh(); }
    } catch {
      setErr("That didn't send. Check your signal and try again.");
    }
    setBusy("");
  }

  const form = (
    <div className="mt-4 space-y-4">
      {!est && <label className="block font-semibold">
        Your hours
        <input value={f.hours} onChange={(e) => { setF({ ...f, hours: e.target.value }); setErr(""); }} inputMode="decimal" placeholder="4.5" className={field + " mt-1.5 font-normal"} />
        {clocked >= 60 && <span className="mt-1.5 block text-sm font-normal text-[var(--muted)]">The clock says {worked(clocked)}. Change it if that&apos;s wrong. Harrison sees both.</span>}
      </label>}
      {!est && making > 0 && <p className="rounded-lg bg-[var(--success-bg)] p-3.5 text-[var(--success)]">You made <b className="text-2xl">{exact(making)}</b></p>}
      <div>
        <label className="font-semibold" htmlFor={"amt" + job.id}>{est ? "About how much it needs" : "How much you used"}</label>
        <div className="mt-1.5 flex gap-2">
          <input id={"amt" + job.id} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} inputMode="decimal" placeholder={f.unit === "bags" ? "50" : "2"} className={field} />
          <div className="flex shrink-0 rounded-xl bg-[var(--paper-deep)] p-1">
            {(["bags", "yards"] as const).map((u) => (
              <button key={u} type="button" aria-pressed={f.unit === u} onClick={() => setF({ ...f, unit: u })} className={"rounded-lg px-3.5 capitalize " + (f.unit === u ? "bg-[var(--clay)] font-semibold text-[var(--on-clay)]" : "text-[var(--ink-soft)]")}>{u}</button>
            ))}
          </div>
        </div>
      </div>
      <label className="block font-semibold">
        {est ? "Measurements and notes" : "Anything Harrison should know?"}
        <textarea value={f.note} onChange={(e) => { setF({ ...f, note: e.target.value }); setErr(""); }} rows={est ? 4 : 2} maxLength={1000} placeholder={est ? "Side yard is 40 ft by 6 ft. Gate is 3 ft wide." : "Optional"} className={field + " mt-1.5 font-normal"} />
      </label>
      <input ref={picker} type="file" accept="image/*" multiple className="hidden" onChange={(e) => { setFiles([...files, ...Array.from(e.target.files ?? [])].slice(0, 12)); setErr(""); e.target.value = ""; }} />
      <button type="button" onClick={() => picker.current?.click()} className="w-full rounded-xl border-2 border-dashed border-[var(--line-strong)] px-4 py-3.5 font-semibold text-[var(--ink-soft)]">
        {files.length ? `${files.length} ${files.length === 1 ? "photo" : "photos"} picked. Add more` : "Add photos"}
      </button>
      {files.length > 0 && <button type="button" disabled={!!busy} onClick={() => setFiles([])} className="-mt-2 min-h-11 text-[var(--ink-soft)] underline underline-offset-4">Take photos off</button>}
      {err && <p role="alert" className="font-medium text-[var(--danger)]">{err}</p>}
      <button type="button" disabled={!!busy} onClick={send} className="w-full rounded-xl bg-[var(--clay)] px-5 py-3.5 font-semibold text-white disabled:opacity-60">{busy || "Submit"}</button>
      {est && <p className="text-center text-[var(--ink-soft)]">You made <b className="text-[var(--success)]">{exact(making)}</b>.</p>}
      <button type="button" disabled={!!busy} onClick={() => { setOpen(false); setErr(""); }} className="min-h-11 w-full text-[var(--ink-soft)]">Cancel</button>
    </div>
  );

  if (r) {
    return (
      <article className="rounded-xl border border-[var(--line)] p-5">
        <p className="text-sm text-[var(--ink-soft)]">{when}</p>
        <h3 className="text-lg font-semibold">{job.customer}</h3>
        <p className="mt-1 font-medium text-[var(--success)]">{r.paid ? "Paid." : r.approved ? "All set." : "Submitted."}</p>
        {r.pay != null && !open && (
          <div className="mt-3 rounded-lg bg-[var(--success-bg)] p-3.5 text-[var(--success)]">
            <p className="text-2xl font-bold">{exact(Number(r.pay))}</p>
            <p className="text-sm">{r.paid ? "Paid out for this one." : owed > Number(r.pay) ? `You made this. You're owed ${exact(owed)} in all.` : "You made this. It hasn't been paid out yet."}</p>
          </div>
        )}
        <p className="mt-1 text-[var(--ink-soft)]">
          {[est ? "Estimate" : `${r.hours} ${r.hours === 1 ? "hour" : "hours"}`, r.amount != null ? `${est ? "about " : ""}${r.amount} ${r.unit}` : null, job.photos ? `${job.photos} ${job.photos === 1 ? "photo" : "photos"}` : null].filter(Boolean).join(" · ")}
        </p>
        {!r.approved && (open ? form : <button onClick={() => setOpen(true)} className="mt-2 min-h-11 font-semibold text-[var(--clay)] underline underline-offset-4">Change it</button>)}
      </article>
    );
  }

  const upcoming = !canFinish || !!isToday;
  const map = mapsHref(job.address);
  const sms = smsHref(job.phone, `${greeting(job.customer)} this is ${me} with the Mulchachos. ${est ? "I'm on my way to take a look at your project." : "We're on our way!"}`);
  return (
    <article className={"rounded-xl border border-l-4 border-[var(--line)] p-4 " + (est ? "border-l-[var(--amber)]" : "border-l-[var(--clay)]")}>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-lg font-semibold">{timeLabel(job.at)}</p>
        {est && <span className="rounded-full bg-[var(--amber-bg)] px-2.5 py-1 text-xs text-[var(--amber)]">Estimate</span>}
      </div>
      {when && <p className="text-[var(--ink-soft)]">{when}</p>}
      <h3 className="mt-2 text-lg font-semibold">{job.customer}</h3>
      <p className="text-[var(--ink-soft)]">{job.address ?? "No address yet."}</p>
      {(job.material || job.detail) && (
        <div className="mt-4 border-t border-[var(--line)] pt-4">
          <p className="font-medium">{job.material ?? job.detail}</p>
          {job.material && job.detail && <p className="text-[var(--ink-soft)]">{job.detail}</p>}
        </div>
      )}
      {job.note && <p className="mt-4 whitespace-pre-line rounded-lg border-l-4 border-[var(--amber)] bg-[var(--amber-bg)] p-3.5"><b>Notes:</b> {job.note}</p>}

      {!open && upcoming && (
        <div className="mt-4">
          {job.answer === "in" && <p className="text-[var(--success)]">You&apos;re in.{!job.clock_in && <button type="button" disabled={!!busy} onClick={() => answer(false)} className="ml-2 min-h-11 text-sm text-[var(--muted)] underline underline-offset-4">Can&apos;t make it anymore?</button>}</p>}
          {job.answer === "out" && <p className="text-[var(--amber)]">You said you can&apos;t make it.<button type="button" disabled={!!busy} onClick={() => answer(true)} className="ml-2 min-h-11 text-sm underline underline-offset-4">I can now</button></p>}
          {!job.answer && (
            <div className="grid grid-cols-2 gap-2.5">
              <button type="button" disabled={!!busy} onClick={() => answer(true)} className="min-h-12 rounded-xl bg-[var(--success)] px-3 font-semibold text-[var(--on-success)] disabled:opacity-60">{busy === "in" ? "Sending…" : "I'm in"}</button>
              <button type="button" disabled={!!busy} onClick={() => answer(false)} className={side + " disabled:opacity-60"}>{busy === "out" ? "Sending…" : "Can't make it"}</button>
            </div>
          )}
        </div>
      )}
      {!open && (
        <>
          {job.clock_in && (
            <div className="mt-4 rounded-lg bg-[var(--success-bg)] p-3.5 text-[var(--success)]">
              <p className="text-2xl font-bold">{now ? worked(clocked) : "On the clock"}</p>
              <p className="text-sm">Clocked in at {clockTime(job.clock_in)}</p>
            </div>
          )}
          <div className="mt-5 grid grid-cols-2 gap-2.5">
            {map && <a href={map} className={side + " col-span-2"}>Directions</a>}
            {isToday && sms && <a href={sms} className={side}>{est ? "On my way" : "On our way"}</a>}
            {job.phone && <a href={`tel:${job.phone}`} className={side + (isToday && sms ? "" : " col-span-2")}>Call</a>}
          </div>
          {est && canFinish && job.answer !== "out" && <button type="button" onClick={() => { setErr(""); setOpen(true); }} className="mt-2.5 w-full rounded-xl bg-[var(--clay)] px-5 py-3.5 font-semibold text-white">Visit done</button>}
          {est && <p className="mt-3 text-sm text-[var(--muted)]">Measure the area and take a few photos. This pays 1 hour.</p>}
          {!est && canFinish && isToday && job.answer !== "out" && (
            <button type="button" disabled={!!busy} onClick={() => punch(!job.clock_in)} className="mt-2.5 w-full rounded-xl bg-[var(--clay)] px-5 py-3.5 font-semibold text-white disabled:opacity-60">
              {/^Clocking/.test(busy) ? busy : job.clock_in ? "Clock out" : job.clock_seconds ? "Clock back in" : "Clock in"}
            </button>
          )}
          {!est && canFinish && !job.clock_in && <button type="button" onClick={() => { if (job.clock_seconds && !f.hours) setF({ ...f, hours: String(quarterHours(job.clock_seconds)) }); setErr(""); setOpen(true); }} className={"mt-2.5 w-full rounded-xl px-5 py-3.5 " + (job.clock_seconds || !isToday ? "bg-[var(--clay)] font-semibold text-white" : "border border-[var(--line-strong)]")}>{job.clock_seconds ? `Submit ${worked(job.clock_seconds)}` : "Add hours yourself"}</button>}
          {err && <p role="alert" className="mt-3 text-[var(--danger)]">{err}</p>}
        </>
      )}
      {open && form}
    </article>
  );
}
