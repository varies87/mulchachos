"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { sendReport } from "@/app/crew/actions";
import { supabaseBrowser } from "@/lib/supabase-browser";
import { greeting, mapsHref, smsHref, timeLabel } from "@/lib/tracker";
import { shrink } from "@/lib/shrink";
import type { CrewJobView } from "@/lib/crew";

const field = "w-full rounded-xl border border-[var(--line-strong)] bg-[var(--paper)] px-3.5 py-3 text-base focus:border-[var(--clay)] focus:outline-none";
const side = "flex min-h-12 items-center justify-center rounded-xl border border-[var(--line-strong)] px-3 py-3 text-center text-[15px]";

export default function CrewJob({ job, crewKey, me, when, canFinish, isToday }: {
  job: CrewJobView; crewKey: string; me: string; when?: string; canFinish?: boolean; isToday?: boolean;
}) {
  const router = useRouter();
  const picker = useRef<HTMLInputElement>(null);
  const r = job.report;
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({
    hours: r ? String(r.hours) : "", amount: r?.amount != null ? String(r.amount) : "",
    unit: r?.unit ?? (/rock|gravel|granite|pebble|soil/i.test(job.material ?? "") ? "yards" : "bags"), note: r?.note ?? "",
  });
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");

  // Photos go first. Once the hours are in, this card moves to Done and its picked photos are gone.
  async function send() {
    setErr("");
    if (!(Number(f.hours) > 0 && Number(f.hours) <= 24)) { setErr("Put in your hours, like 3 or 4.5."); return; }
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
      setErr(`${left.length === 1 ? "A photo" : `${left.length} photos`} didn't upload, so nothing was sent yet. Try again, or take ${left.length === 1 ? "it" : "them"} off and send.`);
      setBusy("");
      return;
    }
    setBusy("Sending…");
    try {
      const problem = await sendReport(crewKey, job.id, f);
      if (problem) setErr(problem);
      else { setOpen(false); router.refresh(); }
    } catch {
      setErr("That didn't send. Check your signal and try again.");
    }
    setBusy("");
  }

  const form = (
    <div className="mt-4 space-y-4">
      <label className="block font-semibold">
        Your hours
        <input value={f.hours} onChange={(e) => { setF({ ...f, hours: e.target.value }); setErr(""); }} inputMode="decimal" placeholder="4.5" className={field + " mt-1.5 font-normal"} />
      </label>
      <div>
        <label className="font-semibold" htmlFor={"amt" + job.id}>How much you used</label>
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
        Anything Harrison should know?
        <textarea value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} rows={2} maxLength={1000} placeholder="Optional" className={field + " mt-1.5 font-normal"} />
      </label>
      <input ref={picker} type="file" accept="image/*" multiple className="hidden" onChange={(e) => { setFiles([...files, ...Array.from(e.target.files ?? [])].slice(0, 12)); e.target.value = ""; }} />
      <button type="button" onClick={() => picker.current?.click()} className="w-full rounded-xl border-2 border-dashed border-[var(--line-strong)] px-4 py-3.5 font-semibold text-[var(--ink-soft)]">
        {files.length ? `${files.length} ${files.length === 1 ? "photo" : "photos"} picked. Add more` : "Add photos"}
      </button>
      {files.length > 0 && <button type="button" disabled={!!busy} onClick={() => setFiles([])} className="-mt-2 min-h-11 text-[var(--ink-soft)] underline underline-offset-4">Take photos off</button>}
      {err && <p role="alert" className="font-medium text-[var(--danger)]">{err}</p>}
      <button type="button" disabled={!!busy} onClick={send} className="w-full rounded-xl bg-[var(--clay)] px-5 py-3.5 font-semibold text-white disabled:opacity-60">{busy || "Send to Harrison"}</button>
      <button type="button" disabled={!!busy} onClick={() => { setOpen(false); setErr(""); }} className="min-h-11 w-full text-[var(--ink-soft)]">Cancel</button>
    </div>
  );

  if (r) {
    return (
      <article className="rounded-xl border border-[var(--line)] p-5">
        <p className="text-sm text-[var(--ink-soft)]">{when}</p>
        <h3 className="text-lg font-semibold">{job.customer}</h3>
        <p className="mt-1 font-medium text-[var(--success)]">{r.approved ? "Harrison checked it." : "Sent to Harrison."}</p>
        <p className="mt-1 text-[var(--ink-soft)]">
          {[`${r.hours} ${r.hours === 1 ? "hour" : "hours"}`, r.amount != null ? `${r.amount} ${r.unit}` : null, job.photos ? `${job.photos} ${job.photos === 1 ? "photo" : "photos"}` : null].filter(Boolean).join(" · ")}
        </p>
        {!r.approved && (open ? form : <button onClick={() => setOpen(true)} className="mt-2 min-h-11 font-semibold text-[var(--clay)] underline underline-offset-4">Change it</button>)}
      </article>
    );
  }

  const map = mapsHref(job.address);
  const sms = smsHref(job.phone, `${greeting(job.customer)} this is ${me} with the Mulchachos. We're on our way!`);
  return (
    <article className="rounded-xl border border-l-4 border-[var(--line)] border-l-[var(--clay)] p-4">
      <p className="text-lg font-semibold">{timeLabel(job.at)}</p>
      {when && <p className="text-[var(--ink-soft)]">{when}</p>}
      <h3 className="mt-2 text-lg font-semibold">{job.customer}</h3>
      <p className="text-[var(--ink-soft)]">{job.address ?? "No address yet. Ask Harrison."}</p>
      {(job.material || job.detail) && (
        <div className="mt-4 border-t border-[var(--line)] pt-4">
          <p className="font-medium">{job.material ?? job.detail}</p>
          {job.material && job.detail && <p className="text-[var(--ink-soft)]">{job.detail}</p>}
        </div>
      )}
      {job.note && <p className="mt-4 whitespace-pre-line rounded-lg border-l-4 border-[var(--amber)] bg-[var(--amber-bg)] p-3.5"><b>From Harrison:</b> {job.note}</p>}

      {!open && (
        <>
          <div className="mt-5 grid grid-cols-2 gap-2.5">
            {map && <a href={map} className={side + " col-span-2"}>Directions</a>}
            {isToday && sms && <a href={sms} className={side}>On our way</a>}
            {job.phone && <a href={`tel:${job.phone}`} className={side + (isToday && sms ? "" : " col-span-2")}>Call</a>}
          </div>
          {canFinish && <button onClick={() => setOpen(true)} className="mt-2.5 w-full rounded-xl bg-[var(--clay)] px-5 py-3.5 font-semibold text-white">Job&apos;s done</button>}
        </>
      )}
      {open && form}
    </article>
  );
}
