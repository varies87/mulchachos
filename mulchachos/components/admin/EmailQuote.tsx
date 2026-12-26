"use client";

import { useState, useTransition } from "react";
import { emailQuote } from "@/app/admin/tracker-actions";
import { draftQuote, setJobPrice } from "@/app/admin/quote-actions";

export default function EmailQuote({
  customerId,
  jobId,
  email,
  defaultSubject,
  defaultBody,
  initialNotes,
  jobPrice,
}: {
  customerId: string;
  jobId: string;
  email: string;
  defaultSubject: string;
  defaultBody: string;
  initialNotes: string;
  jobPrice: number | null;
}) {
  const [to, setTo] = useState(email);
  const [subject, setSubject] = useState(defaultSubject);
  const [body, setBody] = useState(defaultBody);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [notes, setNotes] = useState(initialNotes);
  const [check, setCheck] = useState<string | null>(null);
  const [price, setPrice] = useState<number | null>(null);
  const [writing, startWrite] = useTransition();
  const [pending, start] = useTransition();
  const field = "w-full rounded-lg border border-[var(--line)] bg-transparent px-3 py-2 text-sm";

  return (
    <details className="mt-3">
      <summary className="cursor-pointer text-sm text-[var(--clay)]">Email quote</summary>
      <div className="mt-2 grid gap-2">
        <label className="text-xs text-[var(--muted)]">Notes for Claude (size, material, depth, what they said, price you have in mind)</label>
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} placeholder="e.g. front beds, about 400 sq ft, 3 inches of hardwood mulch, dog in back yard, wants it before the 10th" className={field} />
        <button
          disabled={writing}
          onClick={() =>
            startWrite(async () => {
              setMsg(null);
              const r = await draftQuote(jobId, notes);
              if (!r.ok) { setMsg({ ok: false, text: r.error ?? "Couldn't write it." }); return; }
              setSubject(r.subject ?? subject);
              setBody(r.body ?? body);
              setCheck(r.check ?? null);
              setPrice(r.price ?? null);
            })
          }
          className="rounded-lg border border-[var(--clay)] px-4 py-2.5 text-sm font-medium text-[var(--clay)] disabled:opacity-50"
        >
          {writing ? "Claude is writing…" : "Write it with Claude"}
        </button>
        {check && <p className="rounded-lg bg-[var(--paper-warm)] p-3 text-xs text-[var(--ink-soft)]">Check: {check}</p>}
        {price != null && price !== jobPrice && (
          <button
            onClick={() => start(async () => { await setJobPrice(jobId, customerId, price); setMsg({ ok: true, text: `Job price set to $${price}.` }); })}
            className="text-left text-sm text-[var(--clay)] underline"
          >
            Use ${price} as the job price
          </button>
        )}
        <input value={to} onChange={(e) => setTo(e.target.value)} type="email" placeholder="Customer email" className={field} />
        <input value={subject} onChange={(e) => setSubject(e.target.value)} className={field} />
        <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={10} className={field} />
        <p className="text-xs text-[var(--muted)]">Sends from harrison@prestonhollowmulchachos.com. You get a copy.</p>
        <button
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await emailQuote({ customerId, jobId, to, subject, body });
              setMsg({ ok: r.ok, text: r.ok ? `Sent to ${to}.` : r.error ?? "Didn't send." });
            })
          }
          className="rounded-lg bg-[var(--clay)] px-4 py-2.5 text-sm font-medium text-white disabled:opacity-50"
        >
          {pending ? "Sending…" : "Send quote"}
        </button>
        {msg && <p className={"text-sm " + (msg.ok ? "text-[var(--success)]" : "text-[var(--danger)]")}>{msg.text}</p>}
      </div>
    </details>
  );
}
