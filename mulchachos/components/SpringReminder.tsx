"use client";

import { useActionState } from "react";
import { joinSpringList } from "@/app/spring-actions";

/** "Email me about mulch in the spring." Lands in Admin > Spring. */
export default function SpringReminder() {
  const [state, action, pending] = useActionState(joinSpringList, {} as { ok?: boolean; error?: string });

  return (
    <section className="border-t border-[var(--line)] bg-[var(--paper-warm)]">
      <div className="mx-auto grid max-w-6xl items-center gap-6 px-6 py-14 md:grid-cols-2">
        <div>
          <h2 className="text-3xl font-extrabold">Not ready until spring?</h2>
          <p className="mt-3 max-w-md text-[var(--ink-soft)]">
            Leave your email and we&apos;ll remind you when it&apos;s time for fresh mulch.
          </p>
        </div>
        {state.ok ? (
          <p role="status" className="text-lg font-medium">You&apos;re on the list. Talk to you in the spring.</p>
        ) : (
          <form action={action}>
            <div className="flex flex-col gap-3 sm:flex-row">
              <label htmlFor="spring-email" className="sr-only">Email</label>
              <input id="spring-email" name="email" type="email" required autoComplete="email" placeholder="you@email.com" className="w-full rounded-full border border-[var(--line-strong)] bg-[var(--paper)] px-5 py-3 focus:border-[var(--clay)] focus:outline-none" />
              <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
              <button disabled={pending} className="shrink-0 rounded-full bg-[var(--clay)] px-6 py-3 font-medium text-white hover:bg-[var(--clay-deep)] disabled:opacity-50">
                {pending ? "Adding…" : "Remind me"}
              </button>
            </div>
            {state.error && <p role="alert" className="mt-2 text-sm text-[var(--danger)]">{state.error}</p>}
            <p className="mt-2 text-sm text-[var(--muted)]">Just a spring reminder. Reply &quot;stop&quot; any time.</p>
          </form>
        )}
      </div>
    </section>
  );
}
