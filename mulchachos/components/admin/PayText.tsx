"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { invoiceOn, invoiceUrl } from "@/lib/invoice";
import { askedForPayment, markPaid, saveInvoice } from "@/app/admin/tracker-actions";
import { addDays, dayLabel, exact, lastAsked, PAY_WAIT, payLate, payText, smsHref, todayDallas, type Customer, type Job } from "@/lib/tracker";

const BTN = "rounded-lg px-4 py-2.5 text-sm ";

/** A finished job that isn't paid: text them the total, nudge them later, mark it paid. */
export default function PayText({ job, customer }: { job: Job; customer: Pick<Customer, "id" | "name" | "phone" | "no_texts"> }) {
  const [, go] = useTransition();
  const today = todayDallas();
  const [bill, setBill] = useState(invoiceOn(job));
  const asked = lastAsked(job);
  const late = payLate(job, today);
  const waiting = !!asked && !late;
  const blocked = !job.price ? "Add the price to text them the total." : customer.no_texts ? "They asked you not to text. Give them a call." : !customer.phone ? "No phone number yet." : null;
  const text = blocked ? "" : payText(customer.name, job, bill && job.invoice_key ? invoiceUrl(job.invoice_key) : null);
  const day = (d: string) => dayLabel(d, today).replace(/^To/, "to");
  return (
    <div>
      {asked && (
        <p className={"text-sm " + (late ? "text-[var(--amber)]" : "text-[var(--muted)]")}>
          {late ? `Asked ${day(asked)}. Time for a reminder.` : `Asked ${day(asked)}. You'll get a reminder ${day(addDays(asked, PAY_WAIT))}.`}
          {asked === today && <button type="button" onClick={() => go(() => askedForPayment(job.id, false))} className="ml-2 underline underline-offset-4">Didn&apos;t send it</button>}
        </p>
      )}
      {!waiting && !blocked && <p className="mt-2 rounded-lg bg-[var(--paper-deep)] p-3 text-sm leading-relaxed [overflow-wrap:anywhere]">{text}</p>}
      {!waiting && !blocked && job.invoice_key && (
        <div className="mt-3">
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input type="checkbox" checked={bill} onChange={(e) => { const on = e.target.checked; setBill(on); go(() => saveInvoice(job.id, { on })); }} className="h-5 w-5 accent-[var(--success)]" />
            <span className="flex-1">Include invoice</span>
            {bill && <a href={`/invoice/${job.invoice_key}`} target="_blank" className="p-2 underline underline-offset-4">See it</a>}
          </label>
          {bill && (
            <label className="block text-xs text-[var(--muted)]">
              Your wording, if you want to change it
              <input defaultValue={job.invoice_line ?? ""} maxLength={400} placeholder="50 bags of mulch, delivered and spread" onBlur={(e) => { const line = e.target.value; if (line.trim() !== (job.invoice_line ?? "")) go(() => saveInvoice(job.id, { line })); }} className="mt-1 block w-full rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3 py-2.5 text-base" />
            </label>
          )}
        </div>
      )}
      {blocked && <p className="text-sm text-[var(--muted)]">{blocked} <Link href={`/admin/clients/${customer.id}`} className="underline underline-offset-4">Open their page</Link></p>}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {!waiting && !blocked && (
          <a href={smsHref(customer.phone, text) ?? undefined} onClick={() => go(() => askedForPayment(job.id, true))} className={BTN + "bg-[var(--clay)] font-medium text-[var(--on-clay)]"}>
            {asked ? "Text a reminder" : `Text for ${exact(Number(job.price))}`}
          </a>
        )}
        <form action={markPaid} className="flex items-center gap-2">
          <input type="hidden" name="job_id" value={job.id} />
          <input type="hidden" name="customer_id" value={job.customer_id} />
          <select key={asked ? "asked" : "new"} name="payment_method" aria-label="How they paid" defaultValue={asked ? "Zelle" : ""} className="rounded-lg border border-[var(--line)] bg-[var(--paper)] px-2 py-2.5 text-sm">
            <option value="">How?</option>
            {["Zelle", "Venmo", "Check", "Cash", "Card", "Other"].map((m) => <option key={m}>{m}</option>)}
          </select>
          <button className={BTN + "bg-[var(--success)] font-semibold text-[var(--on-success)]"}>Paid</button>
        </form>
      </div>
    </div>
  );
}
