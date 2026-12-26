"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase-browser";
import { extractReceipt } from "@/app/admin/receipt-actions";

/** Shrink a phone photo so it uploads fast and reads cleanly. */
async function shrink(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("resize"))), "image/jpeg", 0.85));
}

export default function ReceiptUploader() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  async function onPick(files: FileList | null) {
    if (!files || files.length === 0) return;
    setBusy(true);
    const sb = supabaseBrowser();
    let done = 0;
    const notes: string[] = [];
    for (const f of Array.from(files)) {
      setStatus(`Reading receipt ${done + 1} of ${files.length}…`);
      try {
        const blob = await shrink(f);
        const path = `${new Date().getFullYear()}/${crypto.randomUUID()}.jpg`;
        const { error } = await sb.storage.from("receipts").upload(path, blob, { contentType: "image/jpeg" });
        if (error) throw error;
        const res = await extractReceipt(path);
        if (res.error) notes.push(res.error);
      } catch {
        notes.push("One photo didn't upload.");
      }
      done++;
    }
    setBusy(false);
    setStatus(notes.length ? notes[0] : `Logged ${done} ${done === 1 ? "receipt" : "receipts"}.`);
    if (input.current) input.current.value = "";
    router.refresh();
  }

  return (
    <div>
      <input ref={input} type="file" accept="image/*" multiple className="hidden" onChange={(e) => onPick(e.target.files)} />
      <button
        onClick={() => input.current?.click()}
        disabled={busy}
        className="w-full rounded-xl bg-[var(--clay)] px-5 py-4 font-medium text-white disabled:opacity-60"
      >
        {busy ? "Working…" : "Add receipts"}
      </button>
      {status && <p className="mt-2 text-sm text-[var(--muted)]">{status}</p>}
    </div>
  );
}
