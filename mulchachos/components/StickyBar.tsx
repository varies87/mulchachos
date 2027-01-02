"use client";

import { useEffect, useState } from "react";
import { count } from "@/lib/pixel";
import TextUs from "./TextUs";

/**
 * Phones only. Once someone scrolls past the form, the two ways to reach us
 * stay within thumb reach. Hidden while the form itself is on screen.
 */
export default function StickyBar() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const form = document.getElementById("quote");
    if (!form) return;
    const check = () => setShow(form.getBoundingClientRect().bottom < 0);
    check();
    window.addEventListener("scroll", check, { passive: true });
    return () => window.removeEventListener("scroll", check);
  }, []);

  return (
    <>
      {/* Keeps the bar from covering the last lines of the footer. */}
      <div aria-hidden="true" className="h-20 sm:hidden" />
      <div
        className={
          "fixed inset-x-0 bottom-0 z-40 flex gap-2 border-t border-[var(--line)] bg-[var(--paper)] px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] transition-transform duration-200 sm:hidden " +
          (show ? "translate-y-0" : "translate-y-full")
        }
        inert={!show}
      >
        <a href="#quote" onClick={() => count("Bottom bar: estimate")} className="flex-1 rounded-full bg-[var(--clay)] py-3 text-center font-medium text-white">
          Get a free estimate
        </a>
        <TextUs className="rounded-full border-2 border-[var(--clay)] px-5 py-3 font-medium text-[var(--clay)]">Text us</TextUs>
      </div>
    </>
  );
}
