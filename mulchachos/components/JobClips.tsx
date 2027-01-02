"use client";

import { useEffect, useRef } from "react";

const CLIPS = [
  { src: "clip1", caption: "Rock coming off the trailer" },
  { src: "clip5", caption: "Gravel along the house" },
  { src: "clip3", caption: "Gravel around the plants" },
  { src: "weed-fabric", caption: "Weed fabric down before the rock" },
  { src: "clip2", caption: "Fresh mulch along a fence" },
  { src: "clip4", caption: "Spreading mulch by hand" },
  { src: "clip6", caption: "Mulched front beds" },
];

/**
 * Job videos for the Past jobs page. Each tile starts as a small still image.
 * Its video is only fetched when the tile scrolls into view, and it pauses
 * when it leaves, so a phone never downloads or plays them all at once.
 */
export default function JobClips() {
  const root = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return; // stills only
    const io = new IntersectionObserver(
      (entries) => entries.forEach((entry) => {
        const v = entry.target as HTMLVideoElement;
        if (entry.isIntersecting) {
          if (!v.src && v.dataset.src) v.src = v.dataset.src;
          v.play().catch(() => {});
        } else v.pause();
      }),
      { threshold: 0.35 }
    );
    el.querySelectorAll("video").forEach((v) => io.observe(v));
    return () => io.disconnect();
  }, []);

  return (
    <ul ref={root} className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {CLIPS.map((c) => (
        <li key={c.src}>
          <video data-src={`/video/${c.src}.mp4`} poster={`/video/${c.src}.jpg`} muted loop playsInline preload="none" aria-label={c.caption} className="aspect-[9/16] w-full rounded-xl bg-[var(--paper-deep)] object-cover" />
          <p className="mt-1.5 text-base text-[var(--ink-soft)]">{c.caption}</p>
        </li>
      ))}
    </ul>
  );
}
