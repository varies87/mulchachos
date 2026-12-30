"use client";

import { useEffect } from "react";
import { count } from "@/lib/pixel";

/** Counts call taps and people who start the form, so we can see where visitors stop. No contents, just that it happened. */
export default function TapCounter() {
  useEffect(() => {
    let started = "";
    const tap = (e: MouseEvent) => {
      if (e.target instanceof Element && e.target.closest('a[href^="tel:"]')) count("Call tapped");
    };
    const start = (e: Event) => {
      const path = window.location.pathname;
      if (started !== path && e.target instanceof Element && e.target.closest("[data-estimate-form]")) {
        started = path;
        count("Form started");
      }
    };
    document.addEventListener("click", tap);
    document.addEventListener("input", start);
    return () => { document.removeEventListener("click", tap); document.removeEventListener("input", start); };
  }, []);
  return null;
}
