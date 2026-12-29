"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { emailQuote } from "@/app/admin/tracker-actions";
import { draftQuote, markQuoteTexted, previewQuotePdf, saveQuote, saveQuoteDraft, setJobPrice } from "@/app/admin/quote-actions";

interface Item { description: string; qty: string; unit: string; unitPrice: string; amount: string }
interface Draft {
  notes?: string; subject?: string; body?: string; to?: string; title?: string; intro?: string; pdfNotes?: string; check?: string | null; items?: Item[];
}

export default function EmailQuote({
  customerId,
  jobId,
  email,
  defaultSubject,
  defaultBody,
  initialNotes,
  jobPrice,
  initialItem,
  phone,
  firstName,
  initialDraft,
}: {
  customerId: string;
  jobId: string;
  email: string;
  defaultSubject: string;
  defaultBody: string;
  initialNotes: string;
  jobPrice: number | null;
  initialItem: string;
  phone: string;
  firstName: string;
  initialDraft: unknown;
}) {
  const d = (initialDraft && typeof initialDraft === "object" ? initialDraft : {}) as Draft;
  const [to, setTo] = useState(d.to ?? email);
  const [subject, setSubject] = useState(d.subject ?? defaultSubject);
  const [body, setBody] = useState(d.body ?? defaultBody);
  const [notes, setNotes] = useState(d.notes ?? initialNotes);
  const [title, setTitle] = useState(d.title ?? "");
  const [intro, setIntro] = useState(d.intro ?? "");
  const [pdfNotes, setPdfNotes] = useState(d.pdfNotes ?? "");
  const [items, setItems] = useState<Item[]>(d.items?.length ? d.items : [{ description: initialItem, qty: "", unit: "", unitPrice: "", amount: jobPrice != null ? String(jobPrice) : "" }]);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfName, setPdfName] = useState("Quote.pdf");
  const [saved, setSaved] = useState<{ url: string; logId?: string; file: File | null; name: string } | null>(null);
  const [check, setCheck] = useState<string | null>(d.check ?? null);
  const [draftNote, setDraftNote] = useState<string | null>(initialDraft ? "Draft restored" : null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [writing, startWrite] = useTransition();
  const [pending, start] = useTransition();
  const field = "w-full rounded-lg border border-[var(--line)] bg-transparent px-3 py-2 text-sm";

  const n = (v: string) => (v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : null);
  // With a quantity and a unit price the amount is worked out for you.
  const autoAmount = (i: Item) => {
    const q = n(i.qty), u = n(i.unitPrice);
    return q != null && u != null && q > 0 && u > 0 ? Math.round(q * u * 100) / 100 : null;
  };
  const parsed = items
    .map((i) => ({
      description: i.description.trim(),
      qty: n(i.qty),
      unit: i.unit.trim() || null,
      unitPrice: n(i.unitPrice),
      amount: autoAmount(i) ?? Number(i.amount),
    }))
    .filter((i) => i.description && Number.isFinite(i.amount) && i.amount > 0);
  const total = parsed.reduce((s, i) => s + i.amount, 0);
  const setItem = (idx: number, patch: Partial<Item>) => setItems((a) => a.map((x, i) => (i === idx ? { ...x, ...patch } : x)));

  // Save the working quote to the job as it changes, so closing the app loses nothing.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const t = setTimeout(async () => {
      try {
        await saveQuoteDraft(jobId, { notes, subject, body, to, title, intro, pdfNotes, check, items });
        setDraftNote("Draft saved");
      } catch {
        setDraftNote("Couldn't save the draft");
      }
    }, 800);
    return () => clearTimeout(t);
  }, [jobId, notes, subject, body, to, title, intro, pdfNotes, check, items]);

  return (
    <details className="mt-3" open={!!initialDraft}>
      <summary className="cursor-pointer text-sm text-[var(--clay)]">Email quote (PDF)</summary>
      <div className="mt-2 grid gap-2">
        {draftNote && <p className="text-xs text-[var(--success)]">{draftNote}. Your quote is kept on this job until you send it.</p>}
        <label className="text-xs text-[var(--muted)]">Notes for Claude (size, material, depth, what they said, price you have in mind)</label>
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} placeholder="e.g. front beds, about 400 sq ft, 3 inches of hardwood mulch, dog in back yard, wants it before the 10th" className={field} />
        <button
          disabled={writing}
          onClick={() =>
            startWrite(async () => {
              setMsg(null);
              if (draftNote && !window.confirm("Replace your current draft with a new one from Claude?")) return;
              const r = await draftQuote(jobId, notes);
              if (!r.ok) { setMsg({ ok: false, text: r.error ?? "Couldn't write it." }); return; }
              setSubject(r.subject ?? subject);
              setBody(r.body ?? body);
              setTitle(r.title ?? "");
              setIntro(r.intro ?? "");
              setPdfNotes(r.notes ?? "");
              if (r.items?.length) setItems(r.items.map((i) => ({ description: i.description, qty: i.qty != null ? String(i.qty) : "", unit: i.unit ?? "", unitPrice: i.unitPrice != null ? String(i.unitPrice) : "", amount: String(i.amount) })));
              setCheck(r.check ?? null);
            })
          }
          className="rounded-lg border border-[var(--clay)] px-4 py-2.5 text-sm font-medium text-[var(--clay)] disabled:opacity-50"
        >
          {writing ? "Claude is writing…" : "Write it with Claude"}
        </button>
        {check && <p className="rounded-lg bg-[var(--paper-warm)] p-3 text-xs text-[var(--ink-soft)]">Check: {check}</p>}

        <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">In the PDF</p>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Job title (e.g. Salt and Pepper River Rock with Weed Fabric)" className={field} />
        <textarea value={intro} onChange={(e) => setIntro(e.target.value)} rows={2} placeholder="Short intro line (optional)" className={field} />
        {items.map((it, idx) => (
          <div key={idx} className="grid gap-2 rounded-lg border border-[var(--line)] p-2">
            <textarea value={it.description} onChange={(e) => setItem(idx, { description: e.target.value })} rows={2} placeholder="What it is (material, area, depth)" className={field} />
            <div className="grid grid-cols-3 gap-2">
              <input value={it.qty} onChange={(e) => setItem(idx, { qty: e.target.value })} inputMode="decimal" placeholder="Qty" className={field} />
              <input value={it.unit} onChange={(e) => setItem(idx, { unit: e.target.value })} placeholder="Unit (cu yd)" className={field} />
              <input value={it.unitPrice} onChange={(e) => setItem(idx, { unitPrice: e.target.value })} inputMode="decimal" placeholder="$ each" className={field} />
            </div>
            <div className="flex items-center justify-between gap-2">
              {autoAmount(it) != null ? (
                <p className="text-sm font-semibold">${autoAmount(it)!.toLocaleString("en-US")}</p>
              ) : (
                <input value={it.amount} onChange={(e) => setItem(idx, { amount: e.target.value })} inputMode="decimal" placeholder="Line total $" className={field + " w-36"} />
              )}
              {items.length > 1 && (
                <button onClick={() => setItems((a) => a.filter((_, i) => i !== idx))} className="text-xs text-[var(--muted)]">Remove</button>
              )}
            </div>
          </div>
        ))}
        <div className="flex items-center justify-between">
          <button onClick={() => setItems((a) => [...a, { description: "", qty: "", unit: "", unitPrice: "", amount: "" }])} className="text-sm text-[var(--clay)]">+ Add a line</button>
          <p className="text-sm font-semibold">Total ${total.toLocaleString("en-US")}</p>
        </div>
        <textarea value={pdfNotes} onChange={(e) => setPdfNotes(e.target.value)} rows={2} placeholder="PDF notes (optional)" className={field} />
        {total > 0 && total !== jobPrice && (
          <button
            onClick={() => start(async () => { await setJobPrice(jobId, customerId, total); setMsg({ ok: true, text: `Job price set to $${total}.` }); })}
            className="text-left text-sm text-[var(--clay)] underline"
          >
            Use ${total} as the job price
          </button>
        )}
        <button
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await previewQuotePdf({ customerId, title, intro, items: parsed, notes: pdfNotes });
              if (!r.ok || !r.base64) { setMsg({ ok: false, text: r.error ?? "Couldn't build the PDF." }); return; }
              const bytes = Uint8Array.from(atob(r.base64), (c) => c.charCodeAt(0));
              if (pdfUrl) URL.revokeObjectURL(pdfUrl);
              setPdfName(r.fileName ?? "Quote.pdf");
              setPdfUrl(URL.createObjectURL(new Blob([bytes], { type: "application/pdf" })));
              setMsg(null);
            })
          }
          className="rounded-lg border border-[var(--line)] px-4 py-2.5 text-sm font-medium disabled:opacity-50"
        >
          Preview PDF
        </button>
        {pdfUrl && (
          <a href={pdfUrl} target="_blank" rel="noopener" download={pdfName} className="rounded-lg bg-[var(--paper-warm)] px-4 py-3 text-center text-sm font-medium text-[var(--clay)]">
            Tap to open the PDF
          </a>
        )}

        <button
          disabled={pending}
          onClick={() =>
            start(async () => {
              setMsg(null);
              const r = await saveQuote({ customerId, jobId, title, intro, items: parsed, notes: pdfNotes });
              if (!r.ok || !r.url) { setMsg({ ok: false, text: r.error ?? "Couldn't save the PDF." }); return; }
              let file: File | null = null;
              try {
                const blob = await (await fetch(r.url)).blob();
                file = new File([blob], r.fileName ?? "Mulchachos-Quote.pdf", { type: "application/pdf" });
              } catch { /* sharing the file is optional */ }
              setSaved({ url: r.url, logId: r.logId, file, name: r.fileName ?? "Mulchachos-Quote.pdf" });
              setMsg({ ok: true, text: "Saved to the quote log." });
            })
          }
          className="rounded-lg border border-[var(--line)] px-4 py-2.5 text-sm font-medium disabled:opacity-50"
        >
          Save PDF to send by text
        </button>
        {saved && (
          <div className="grid gap-2 rounded-lg bg-[var(--paper-warm)] p-3">
            {saved.file && typeof navigator !== "undefined" && "share" in navigator && (
              <button
                onClick={async () => {
                  try {
                    await navigator.share({ files: [saved.file as File], text: `Hi ${firstName}, this is Harrison with the Mulchachos. Here is your quote.` });
                    if (saved.logId) await markQuoteTexted(saved.logId, customerId);
                  } catch { /* cancelled */ }
                }}
                className="rounded-lg bg-[var(--clay)] px-4 py-2.5 text-sm font-medium text-white"
              >
                Share the PDF (Messages, AirDrop, Files)
              </button>
            )}
            <a
              href={`sms:${phone}${/iPhone|iPad|iPod/.test(typeof navigator !== "undefined" ? navigator.userAgent : "") ? "&" : "?"}body=${encodeURIComponent(`Hi ${firstName}, this is Harrison with the Mulchachos. Here is your quote: ${saved.url}`)}`}
              onClick={() => { if (saved.logId) void markQuoteTexted(saved.logId, customerId); }}
              className="rounded-lg border border-[var(--clay)] px-4 py-2.5 text-center text-sm font-medium text-[var(--clay)]"
            >
              Text her a link to it
            </a>
            <button
              onClick={async () => { try { await navigator.clipboard.writeText(saved.url); setMsg({ ok: true, text: "Link copied." }); } catch { setMsg({ ok: false, text: "Couldn't copy. Use the open link." }); } }}
              className="text-left text-sm text-[var(--clay)] underline"
            >
              Copy the link
            </button>
            <a href={saved.url} target="_blank" rel="noopener" download={saved.name} className="text-sm text-[var(--clay)] underline">Open or save the PDF</a>
            <p className="text-xs text-[var(--muted)]">The link works for 60 days.</p>
          </div>
        )}

        <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">The email</p>
        <input value={to} onChange={(e) => setTo(e.target.value)} type="email" placeholder="Customer email" className={field} />
        <input value={subject} onChange={(e) => setSubject(e.target.value)} className={field} />
        <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={7} className={field} />
        <p className="text-xs text-[var(--muted)]">Sends from harrison@prestonhollowmulchachos.com with the PDF attached. You get a copy.</p>
        <button
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await emailQuote({ customerId, jobId, to, subject, body, title, intro, items: parsed, notes: pdfNotes });
              setMsg({ ok: r.ok, text: r.ok ? `Sent to ${to} with the PDF.` : r.error ?? "Didn't send." });
            })
          }
          className="rounded-lg bg-[var(--clay)] px-4 py-2.5 text-sm font-medium text-white disabled:opacity-50"
        >
          {pending ? "Working…" : "Send quote"}
        </button>
        {msg && <p className={"text-sm " + (msg.ok ? "text-[var(--success)]" : "text-[var(--danger)]")}>{msg.text}</p>}
      </div>
    </details>
  );
}
