"use client";

import { useState, useTransition } from "react";
import { acceptQuotePage, type QuoteState } from "@/app/quote/[key]/actions";
import { PHONE } from "./SiteHeader";

const SMALL = "text-sm text-[var(--ink-soft)]";

/** How a customer says yes. It asks once more before it counts. */
export default function AcceptQuote({ k, state: start, total, booked, question }: { k: string; state: QuoteState; total: string; booked: string | null; question: string }) {
  const [state, setState] = useState(start);
  const [sure, setSure] = useState(false);
  const [failed, setFailed] = useState(false);
  const [busy, go] = useTransition();
  const accept = () => go(async () => {
    setFailed(false);
    const next = await acceptQuotePage(k).catch(() => null);
    if (next) setState(next); else setFailed(true);
  });
  const ask = <a href={question} className="inline-block py-3 text-sm underline underline-offset-4">Questions? Text us</a>;

  if (state === "accepted") {
    return (
      <div role="status">
        <p className="text-lg font-semibold">You&apos;re all set. Thank you!</p>
        <p className={SMALL + " mt-1"}>{booked ? `You're on the schedule for ${booked}.` : "We'll text you to pick a day."}</p>
        <div className="print:hidden">{ask}</div>
      </div>
    );
  }
  if (state !== "open") {
    return (
      <div>
        <p className="text-lg font-semibold">{state === "changed" ? "There's a newer version of this quote." : "This quote is closed."}</p>
        <p className={SMALL + " mt-1"}>{state === "changed" ? "Use the latest link we sent you." : "Want to start something new?"} Text us at {PHONE} if you need a hand.</p>
        <div className="print:hidden">{ask}</div>
      </div>
    );
  }
  return (
    <div>
      <p className="text-lg font-semibold">Ready to go ahead?</p>
      <p className={SMALL + " mt-1"}>{booked ? `We're holding ${booked} for you.` : "Accept the quote and we'll text you to pick a day."}</p>
      <div className="mt-4 print:hidden">
        {sure ? (
          <div className="flex flex-wrap items-center gap-3">
            <button disabled={busy} onClick={accept} className="min-h-12 rounded-full bg-[var(--clay)] px-6 py-3 font-medium text-white disabled:opacity-60">{busy ? "Sending…" : `Yes, accept ${total}`}</button>
            <button disabled={busy} onClick={() => setSure(false)} className="min-h-12 px-3 text-sm">Not yet</button>
          </div>
        ) : (
          <button onClick={() => setSure(true)} className="min-h-12 rounded-full bg-[var(--clay)] px-6 py-3 font-medium text-white">Accept quote</button>
        )}
        {failed && <p role="alert" className="mt-3 text-sm">That didn&apos;t go through. Try again, or text us at {PHONE}.</p>}
        <div>{ask}</div>
      </div>
    </div>
  );
}
