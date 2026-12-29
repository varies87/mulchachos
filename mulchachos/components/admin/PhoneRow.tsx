"use client";

import Link from "next/link";
import { useActionState } from "react";
import { savePhone } from "@/app/admin/tracker-actions";

export default function PhoneRow({ id, name, about }: { id: string; name: string; about: string }) {
  const [error, save, busy] = useActionState(savePhone, "");
  return (
    <li className="border-t border-[var(--line)] py-4">
      <Link href={`/admin/clients/${id}`} prefetch={false} className="font-medium">{name}</Link>
      <p className="mt-0.5 text-sm text-[var(--muted)]">{about}</p>
      <form action={save} className="mt-2 flex gap-2">
        <input type="hidden" name="customer_id" value={id} />
        <input name="phone" type="tel" required aria-label={`Phone for ${name}`} placeholder="Phone number" className="min-w-0 flex-1 rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3 py-2.5 text-base" />
        <button disabled={busy} className="rounded-lg border border-[var(--line-strong)] px-4 py-2.5 text-sm">{busy ? "Saving" : "Save"}</button>
      </form>
      {error && <p className="mt-2 text-sm text-[var(--danger)]">{error}</p>}
    </li>
  );
}
