"use client";

import { useState } from "react";

export default function CopyLink({ link, className }: { link: string; className: string }) {
  const [note, setNote] = useState("Copy link");
  return (
    <button type="button" className={className} onClick={async () => { try { await navigator.clipboard.writeText(link); setNote("Copied"); } catch { setNote("Couldn't copy"); } setTimeout(() => setNote("Copy link"), 2000); }}>
      {note}
    </button>
  );
}
