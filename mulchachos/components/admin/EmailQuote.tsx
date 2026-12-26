"use client";

import { useState, useTransition } from "react";
import { emailQuote } from "@/app/admin/tracker-actions";

export default function EmailQuote({
  customerId,
  jobId,
  email,
  defaultSubject,
  defaultBody,
}: {
  customerId: string;
  jobId: string;
  email: string;
  defaultSubject: string;
  defaultBody: string;
}) {
  const [to, setTo] = useState(email);
  const [subject, setSubject] = useState(defaultSubject);
  const [body, setBody] = useState(defaultBody);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const field = "w-full rounded-lg border border-[var(--line)] bg-transparent px-3 py-2 text-sm";

  return (
    <details className="mt-3">
      <summary className="cursor-pointer text-sm text-[var(--clay)]">Email quote</summary>
      <div className="mt-2 grid gap-2">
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
