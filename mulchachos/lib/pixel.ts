import { track as countVisit } from "@vercel/analytics";

// Meta Pixel for Preston Hollow Mulchachos. The ID is public: it ships in
// every page Meta's own snippet is pasted into.
export const META_PIXEL_ID = "2475070773020417";

type Fbq = (...args: unknown[]) => void;

/** Count something in our own site stats. The name only, nothing about the person. */
export function count(event: string) {
  try { countVisit(event); } catch { /* counting must never break the page */ }
}

/**
 * Report an event to Meta, if the pixel has loaded. Sends the event name and
 * simple, non-personal details only; never the form contents.
 */
export function track(event: string, params?: Record<string, string | number>, eventId?: string) {
  if (typeof window === "undefined") return;
  // Only the real site reports to Meta. Preview links and local copies stay quiet.
  if (!/(^|\.)prestonhollowmulchachos\.com$/.test(window.location.hostname)) return;
  const fbq = (window as unknown as { fbq?: Fbq }).fbq;
  if (!fbq) return;
  // eventID lets Meta pair this with the same event sent from the server.
  if (eventId) fbq("track", event, params ?? {}, { eventID: eventId });
  else fbq("track", event, params);
}
