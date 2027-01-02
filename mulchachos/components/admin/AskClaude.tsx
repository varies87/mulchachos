"use client";

import { useState, useTransition } from "react";
import { reviewRequest } from "@/app/admin/advisor-actions";

export default function AskClaude({ id }: { id: string }) {
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  function run() {
    setError("");
    start(async () => {
      const res = await reviewRequest(id);
      if (res.error) setError(res.error);
      else setText(res.text ?? "");
    });
  }

  return (
    <div className="mt-4">
      {!text && (
        <button
          onClick={run}
          disabled={pending}
          className="rounded-lg border border-[var(--clay)] px-4 py-2.5 text-sm font-medium text-[var(--clay)] disabled:opacity-60"
        >
          {pending ? "Jarvis is reading it…" : "Ask Jarvis"}
        </button>
      )}
      {error && <p className="mt-2 text-sm text-[var(--danger)]">{error}</p>}
      {text && (
        <div className="rounded-xl border border-[var(--line)] bg-[var(--paper-warm)] p-4">
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-[var(--ink-soft)]">{text}</p>
          <div className="mt-3 flex gap-4 text-sm">
            <button onClick={run} disabled={pending} className="text-[var(--clay)] underline underline-offset-4 disabled:opacity-60">
              {pending ? "Thinking…" : "Redo"}
            </button>
            <button onClick={() => setText("")} className="text-[var(--muted)]">Hide</button>
          </div>
        </div>
      )}
    </div>
  );
}
