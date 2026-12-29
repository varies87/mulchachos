"use client";

import { useState } from "react";

export default function CopyEmails({ emails }: { emails: string[] }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" onClick={async () => { await navigator.clipboard.writeText(emails.join(", ")); setDone(true); }} className="rounded-lg border border-[var(--line-strong)] px-4 py-2.5 text-sm">
      {done ? "Copied" : `Copy ${emails.length === 1 ? "email" : `all ${emails.length} emails`}`}
    </button>
  );
}
