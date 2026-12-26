"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

/** A delete button that asks twice. Tap Delete, then confirm. */
export default function ConfirmDelete({
  label,
  warning,
  onDelete,
  redirectTo,
}: {
  label: string;
  warning: string;
  onDelete: () => Promise<{ ok: boolean; error?: string }>;
  redirectTo?: string;
}) {
  const [asking, setAsking] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  if (!asking) {
    return (
      <button type="button" onClick={() => setAsking(true)} className="mt-3 text-sm text-[var(--danger)]">
        {label}
      </button>
    );
  }
  return (
    <div className="mt-3 rounded-lg border border-[var(--danger)] p-3">
      <p className="text-sm">{warning}</p>
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await onDelete();
              if (!r.ok) { setErr(r.error ?? "Couldn't delete."); return; }
              if (redirectTo) router.push(redirectTo);
              else router.refresh();
            })
          }
          className="rounded-lg bg-[var(--danger)] px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {pending ? "Deleting…" : "Yes, delete"}
        </button>
        <button type="button" onClick={() => { setAsking(false); setErr(null); }} className="rounded-lg border border-[var(--line)] px-4 py-2 text-sm">
          Cancel
        </button>
      </div>
      {err && <p className="mt-2 text-sm text-[var(--danger)]">{err}</p>}
    </div>
  );
}
