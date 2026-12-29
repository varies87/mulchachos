"use client";

import { useTransition } from "react";
import { setRequestStatus } from "@/app/admin/actions";

/** Text or call from the request itself. A new request is marked Texted, which also stops the reminder emails. */
export default function ReplyButtons({ id, status, phone, sms, map }: { id: string; status: string; phone: string; sms: string; map: string | null }) {
  const [, start] = useTransition();
  const mark = () => { if (status === "new") start(() => setRequestStatus(id, "contacted")); };
  return (
    <div className="mt-4 flex flex-wrap gap-2 text-sm">
      <a href={sms} onClick={mark} className="rounded-lg bg-[var(--clay)] px-5 py-2.5 font-medium text-white">Text back</a>
      <a href={`tel:${phone}`} onClick={mark} className="rounded-lg border border-[var(--line-strong)] px-4 py-2.5">Call</a>
      {map && <a href={map} className="rounded-lg border border-[var(--line-strong)] px-4 py-2.5">Map</a>}
    </div>
  );
}
