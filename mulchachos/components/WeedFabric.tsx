"use client";

import { useEffect, useRef } from "react";

const POINTS = [
  { title: "Weeds stay out", body: "Rock doesn't break down, so whatever grows through it stays." },
  { title: "Stone stays put", body: "Without a barrier, rock sinks into the soil and you lose depth." },
]

const CTA =
  "inline-block rounded-full bg-[var(--clay)] px-6 py-3.5 " +
  "font-medium text-white hover:bg-[var(--clay-deep)]";

/**
 * Why fabric goes under rock. Full width on the materials pages, with a link to
 * the estimator; compact inside the estimator, under its fabric checkbox.
 */
export default function WeedFabric({ compact = false }: { compact?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          if (!v.src && v.dataset.src) v.src = v.dataset.src;
          v.play().catch(() => {});
        } else {
          v.pause();
        }
      },
      { rootMargin: "200px", threshold: 0.2 }
    );

    io.observe(v);
    return () => io.disconnect();
  }, []);

  const video = (
    <video ref={ref} data-src="/video/weed-fabric.mp4" poster="/video/weed-fabric.jpg" muted loop playsInline preload="none" aria-label="Heavy duty weed fabric being laid before rock goes down" className="w-full rounded-lg bg-[var(--paper-deep)]" />
  );

  const body = (
    <div>
      <h2 className={compact ? "text-lg font-bold" : "text-2xl font-extrabold sm:text-3xl"}>
        Heavy duty weed fabric under rock
      </h2>

      <dl className={compact ? "mt-2 space-y-1.5 text-sm" : "mt-4 space-y-3"}>
        {POINTS.map((p) => (
          <div key={p.title}>
            <dt className="inline font-semibold">{p.title}.</dt>{" "}
            <dd className="inline text-[var(--ink-soft)]">{p.body}</dd>
          </div>
        ))}
      </dl>

      {!compact && (
        <a href="/estimate" className={CTA + " mt-6"}>
          Add it to your estimate
        </a>
      )}
    </div>
  );

  if (compact) {
    // Inside the estimator, right under the fabric checkbox: no second control.
    return (
      <div className="mt-4 flex items-start gap-4 rounded-xl border border-[var(--line)] bg-[var(--paper-warm)] p-4">
        <div className="w-24 shrink-0 sm:w-28">{video}</div>
        {body}
      </div>
    );
  }

  return (
    <section className="border-y border-[var(--line)] bg-[var(--paper-warm)]">
      <div className="mx-auto grid max-w-4xl items-center gap-8 px-6 py-12 sm:grid-cols-[200px_1fr]">
        <div className="mx-auto w-40 sm:w-full">{video}</div>
        {body}
      </div>
    </section>
  );
}
