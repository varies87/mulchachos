"use client";

import { useEffect, useRef } from "react";

/** The rock dump, looping in the corner of the crew photo. Small on purpose: the clip is 300px wide. Loads after the page does. */
export default function CornerClip() {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    v.src = "/video/clip1.mp4";
    v.play().catch(() => {});
  }, []);
  return (
    <video ref={ref} poster="/video/clip1.jpg" muted loop playsInline preload="none" aria-label="A trailer load of river rock being dumped on a job" className="absolute -bottom-6 right-4 aspect-square w-[24%] max-w-44 rounded-xl border-4 border-white bg-[var(--paper-deep)] object-cover sm:right-6 lg:-bottom-8 lg:-right-4" />
  );
}
