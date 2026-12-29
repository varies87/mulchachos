"use client";

import { useEffect } from "react";

/**
 * Remembers which ad brought a visitor, so the request form can say so.
 * Ad links carry ?utm_source=...&utm_campaign=...&utm_content=...; visitors
 * often click around (home, estimator) before sending a request, so the tags
 * are kept in a 30-day cookie instead of read at submit time.
 */
export default function UtmCapture() {
  useEffect(() => {
    try {
      const p = new URLSearchParams(window.location.search);
      const source = p.get("utm_source");
      if (!source) return;
      const clean = (v: string | null) => (v ?? "").replace(/[^a-zA-Z0-9 _-]/g, "").slice(0, 40);
      const value = [source, p.get("utm_campaign"), p.get("utm_content")].map(clean).join("|");
      document.cookie = `phm_utm=${encodeURIComponent(value)}; max-age=${60 * 60 * 24 * 30}; path=/; samesite=lax`;
    } catch {
      /* tracking must never break the page */
    }
  }, []);
  return null;
}
