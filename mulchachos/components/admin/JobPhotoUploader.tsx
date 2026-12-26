"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase-browser";
import { addJobPhoto } from "@/app/admin/tracker-actions";

async function shrink(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("resize"))), "image/jpeg", 0.85));
}

export default function JobPhotoUploader({ jobId, customerId }: { jobId: string; customerId: string }) {
  const router = useRouter();
  const before = useRef<HTMLInputElement>(null);
  const after = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  async function upload(files: FileList | null, kind: "before" | "after") {
    if (!files?.length) return;
    setBusy(true);
    setNote("");
    const sb = supabaseBrowser();
    try {
      for (const f of Array.from(files)) {
        const blob = await shrink(f);
        const path = `${jobId}/${crypto.randomUUID()}.jpg`;
        const { error } = await sb.storage.from("job-photos").upload(path, blob, { contentType: "image/jpeg" });
        if (error) throw error;
        const fd = new FormData();
        fd.set("job_id", jobId);
        fd.set("customer_id", customerId);
        fd.set("path", path);
        fd.set("kind", kind);
        await addJobPhoto(fd);
      }
      router.refresh();
    } catch {
      setNote("One photo didn't upload. Try again.");
    }
    setBusy(false);
    if (before.current) before.current.value = "";
    if (after.current) after.current.value = "";
  }

  const btn = "rounded-lg border border-dashed border-[var(--line-strong)] px-4 py-2 text-sm text-[var(--muted)] disabled:opacity-60";
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <input ref={before} type="file" accept="image/*" multiple className="hidden" onChange={(e) => upload(e.target.files, "before")} />
      <input ref={after} type="file" accept="image/*" multiple className="hidden" onChange={(e) => upload(e.target.files, "after")} />
      <button type="button" disabled={busy} onClick={() => before.current?.click()} className={btn}>+ Before photos</button>
      <button type="button" disabled={busy} onClick={() => after.current?.click()} className={btn}>+ After photos</button>
      {busy && <span className="text-sm text-[var(--muted)]">Uploading…</span>}
      {note && <span className="text-sm text-[var(--danger)]">{note}</span>}
    </div>
  );
}
