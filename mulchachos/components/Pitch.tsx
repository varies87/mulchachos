"use client";

import { useEffect, useState } from "react";
import OneScreen from "./OneScreen";

type Mode = "mulch" | "rock";

const PAST = "min-h-12 items-center rounded-full border-2 border-[var(--ink)] px-5 text-lg font-medium";

/**
 * The top of the page: the crew, a headline that follows the Rock / Mulch
 * switch, and the order card. Opens on rock, the bigger job. An ad can open it
 * on mulch with ?for=mulch.
 */
export default function Pitch({
  start,
  price,
  card,
}: {
  start: Mode;
  /** "$8", for the mulch headline. */
  price: string;
  card: Omit<React.ComponentProps<typeof OneScreen>, "mode" | "onMode">;
}) {
  const [mode, setMode] = useState<Mode>(start);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("for");
    if (q === "rock" || q === "mulch") setMode(q);
  }, []);

  return (
    <>
      <div>
        {/* Cut to size ahead of time, so a phone downloads a small file. */}
        <picture>
          <source media="(min-width: 1024px)" srcSet="/crew-wide.webp" width={880} height={660} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/crew-phone.webp"
            alt="The Mulchachos crew in uniform with rakes, shovels, and a wheelbarrow"
            width={660}
            height={330}
            fetchPriority="high"
            decoding="async"
            className="w-full rounded-2xl bg-[var(--paper-deep)]"
          />
        </picture>
        <h1 className="mt-3 text-[min(2.1rem,8.4vw)] font-extrabold leading-[1.03] sm:mt-4 sm:text-6xl lg:text-[3.4rem]">
          {mode === "mulch" ? (
            <>Mulch, spread for <span className="whitespace-nowrap text-[var(--clay-deep)]">{price} a bag.</span></>
          ) : (
            <>Rock, delivered <span className="whitespace-nowrap">and spread.</span></>
          )}
        </h1>
        <p className="mt-1.5 text-[var(--ink-soft)] sm:mt-2 sm:text-lg">
          By Dallas high schoolers.{" "}
          <a href="#reviews" className="whitespace-nowrap font-medium text-[var(--ink)]"><span aria-hidden="true" className="text-[var(--clay)]">★★★★★</span> on Google</a>
        </p>
        {/* On a computer there is room for this beside the card. On a phone it waits below the card, so the card is on the first screen. */}
        <a href="/past-jobs" className={PAST + " mt-4 hidden lg:inline-flex"}>See our past jobs <span aria-hidden="true" className="ml-2">→</span></a>
      </div>

      <div>
        <OneScreen mode={mode} onMode={setMode} {...card} />
        <a href="/past-jobs" className={PAST + " mt-5 flex w-full justify-center lg:hidden"}>See our past jobs <span aria-hidden="true" className="ml-2">→</span></a>
      </div>
    </>
  );
}
