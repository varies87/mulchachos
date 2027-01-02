"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { submitEstimateRequest } from "@/app/request-estimate/actions";
import { count, track } from "@/lib/pixel";
import { PHONE } from "./SiteHeader";
import TextUs from "./TextUs";

/**
 * The whole sales page in one card. Mulch has a price, so people count bags
 * and see the total before they give us anything. Rock is priced per job, so
 * people send a photo or ask us to come measure. Either way the only thing
 * they must type is a phone number.
 */

type Mode = "mulch" | "rock";
type Shot = { id: string; preview: string; path?: string; state: "uploading" | "done" | "error" };

const MAX_PHOTOS = 8;
const MAX_BYTES = 15 * 1024 * 1024;
const SQFT_PER_BAG = 8; // a 2 cu ft bag, spread 3 inches deep

const usd = (n: number) => "$" + (Number.isInteger(n) ? n : n.toFixed(2)).toLocaleString();
const CHIP =
  "cursor-pointer rounded-full border-2 border-[var(--line-strong)] px-1 py-2.5 text-center text-base font-medium " +
  "has-checked:border-[var(--ink)] has-checked:bg-[var(--ink)] has-checked:text-white";
const ROUND =
  "flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-2 border-[var(--ink)] " +
  "text-3xl leading-none font-medium select-none active:bg-[var(--ink)] active:text-white disabled:opacity-30";

export default function OneScreen({
  mode,
  onMode,
  bagPrice,
  minBags,
  sizes,
  mulchSlug,
  mulchName,
  months,
}: {
  mode: Mode;
  onMode: (m: Mode) => void;
  /** Dollars for one bag, delivered and spread. From the price list. */
  bagPrice: number;
  minBags: number;
  /** Small, medium and large, in bags. */
  sizes: [number, number, number];
  mulchSlug: string;
  mulchName: string;
  /** "ASAP" and the next few months, worked out on the server. */
  months: string[];
}) {
  const [bags, setBags] = useState(sizes[0]);
  // What is showing in the box while someone types a number in.
  const [typing, setTyping] = useState<string | null>(null);
  const [when, setWhen] = useState(months[0]);
  const [long, setLong] = useState("");
  const [wide, setWide] = useState("");
  const [visit, setVisit] = useState(false);
  const [shots, setShots] = useState<Shot[]>([]);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [pending, startSend] = useTransition();
  const fileInput = useRef<HTMLInputElement>(null);
  const touched = useRef(false);
  const hold = useRef<{ wait?: number; tick?: number; skipClick?: boolean }>({});

  // A returning visitor gets their bag count back.
  useEffect(() => {
    try {
      const saved = Number(window.localStorage.getItem("phm_bags"));
      if (saved >= minBags && saved <= 400) setBags(saved);
    } catch { /* private browsing: start fresh */ }
  }, [minBags]);

  const clamp = (n: number) => Math.min(400, Math.max(minBags, Math.round(n)));

  function pick(n: number | ((now: number) => number)) {
    setBags((now) => {
      const next = clamp(typeof n === "function" ? n(now) : n);
      try { window.localStorage.setItem("phm_bags", String(next)); } catch { /* fine */ }
      return next;
    });
    if (!touched.current) { touched.current = true; count("Bags changed"); }
  }

  // One tap is one bag. Holding the button keeps counting, so 40 to 60 is a
  // short press and not twenty taps.
  function press(by: 1 | -1) {
    release();
    hold.current.skipClick = true;
    pick((now) => now + by);
    hold.current.wait = window.setTimeout(() => {
      hold.current.tick = window.setInterval(() => pick((now) => now + by), 70);
    }, 350);
  }
  function release() {
    window.clearTimeout(hold.current.wait);
    window.clearInterval(hold.current.tick);
  }
  // Keyboard and screen readers fire a click with no press before it.
  function click(by: 1 | -1) {
    if (hold.current.skipClick) { hold.current.skipClick = false; return; }
    pick((now) => now + by);
  }
  const stepper = (by: 1 | -1) => ({
    onPointerDown: () => press(by),
    onPointerUp: release,
    onPointerLeave: release,
    onPointerCancel: release,
    onClick: () => click(by),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });

  // Length times width in feet. One bag covers 8 square feet, 3 inches deep.
  function measure(l: string, w: string) {
    setLong(l); setWide(w);
    const area = Number(l) * Number(w);
    if (area > 0) pick(Math.ceil(area / SQFT_PER_BAG));
  }

  async function addFiles(list: FileList | null) {
    if (!list) return;
    const files = Array.from(list).slice(0, Math.max(0, MAX_PHOTOS - shots.length));
    // Loaded only when someone adds a photo, so the page itself stays light.
    const { supabaseBrowser } = await import("@/lib/supabase-browser");
    for (const file of files) {
      if (!file.type.startsWith("image/") || file.size > MAX_BYTES) { setError("Photos only, up to 15 MB each."); continue; }
      const id = crypto.randomUUID();
      setShots((p) => [...p, { id, preview: URL.createObjectURL(file), state: "uploading" }]);
      const path = `requests/${id}.${file.name.split(".").pop()?.toLowerCase() ?? "jpg"}`;
      const { error: upErr } = await supabaseBrowser().storage.from("estimate-photos").upload(path, file, { contentType: file.type, upsert: false });
      setShots((p) => p.map((s) => (s.id === id ? { ...s, state: upErr ? "error" : "done", path: upErr ? undefined : path } : s)));
    }
    if (fileInput.current) fileInput.current.value = "";
  }

  const total = Math.round(bags * bagPrice * 100) / 100;
  const uploading = shots.some((s) => s.state === "uploading");

  function send(formData: FormData) {
    const mulch = mode === "mulch";
    const eventId = crypto.randomUUID();
    const set = (k: string, v: string) => formData.set(k, v);
    set("event_id", eventId);
    set("page_url", window.location.href);
    set("depth_inches", "3");
    set("site_visit", visit && !mulch ? "1" : "0");
    set("photo_paths", JSON.stringify(shots.filter((s) => s.path).map((s) => s.path)));
    if (mulch) {
      set("material_slug", mulchSlug);
      set("material_name", mulchName);
      set("square_feet", String(bags * SQFT_PER_BAG));
      set("estimated_total", String(total));
      set("quote_note", `${bags} bags of ${mulchName}, about ${usd(total)}`);
      set("preferred_time", when);
      set("notes", `Wants ${bags} bags of mulch. When: ${when}.`);
    } else {
      set("notes", "Needs: Rock");
    }
    startSend(async () => {
      const res = await submitEstimateRequest(formData);
      if (res?.error) return setError(res.error);
      setError("");
      setSent(true);
      // Tells Meta what the request is worth, so ads can chase bigger jobs.
      track("Lead", mulch ? { content_category: "mulch", value: total, currency: "USD" } : { content_category: "rock" }, eventId);
      count("Request sent");
    });
  }

  if (sent) {
    return (
      <div className="rounded-3xl border-2 border-[var(--ink)] bg-[var(--paper)] p-6 sm:p-8">
        <h2 className="text-3xl font-extrabold">Got it. Thanks!</h2>
        <p className="mt-3 text-lg text-[var(--ink-soft)]">
          {mode === "mulch"
            ? `${bags} bags, about ${usd(total)}. We'll text you within a day to set the day.`
            : visit
              ? "We'll text you within a day to set a time to come measure."
              : "We'll text you a price within a day."}{" "}
          It&apos;ll come from {PHONE}. No payment now.
        </p>
        {shots.length === 0 && !visit && (
          <>
            <p className="mt-5 text-lg font-medium">Want to speed it up? Text us a photo of your beds.</p>
            <TextUs className="mt-3 inline-block rounded-full bg-[var(--ink)] px-7 py-3.5 text-lg font-medium text-white">Text us a photo</TextUs>
          </>
        )}
      </div>
    );
  }

  return (
    <form data-estimate-form action={send} className="rounded-3xl border-2 border-[var(--ink)] bg-[var(--paper)] p-4 sm:p-7">
      {/* Rock or mulch: two plain choices with a filled dot on the one that's picked, like any form. */}
      <p className="mb-2 text-lg font-semibold">What do you need?</p>
      <div role="radiogroup" aria-label="What do you need?" className="grid grid-cols-2 gap-2">
        {(["rock", "mulch"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={mode === m}
            onClick={() => { onMode(m); setError(""); count(m === "rock" ? "Rock picked" : "Mulch picked"); }}
            className={"flex min-h-16 items-center gap-2.5 rounded-2xl border-2 px-3 py-2 text-left leading-tight " + (mode === m ? "border-[var(--ink)] bg-[var(--ink)] text-white" : "border-[var(--line-strong)] bg-[var(--paper)]")}
          >
            <span aria-hidden="true" className={"flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 " + (mode === m ? "border-white" : "border-[var(--ink-soft)]")}>
              {mode === m && <span className="h-3 w-3 rounded-full bg-white" />}
            </span>
            <span>
              <span className="block text-xl font-bold">{m === "rock" ? "Rock" : "Mulch"}</span>
              <span className="block text-base opacity-85">{m === "rock" ? "Free quote" : `${usd(bagPrice)} a bag`}</span>
            </span>
          </button>
        ))}
      </div>

      {mode === "mulch" ? (
        <>
          <p className="mt-5 text-center text-lg font-medium">How many bags?</p>
          <div className="mt-2 flex items-center justify-between gap-2">
            <button type="button" aria-label="One bag fewer" disabled={bags <= minBags} {...stepper(-1)} className={ROUND + " touch-none"}>−</button>
            <label className="text-center">
              <input
                aria-label="Bags"
                inputMode="numeric"
                value={typing ?? String(bags)}
                onFocus={(e) => { setTyping(String(bags)); e.target.select(); }}
                onChange={(e) => {
                  const t = e.target.value.replace(/\D/g, "").slice(0, 3);
                  setTyping(t);
                  if (Number(t) >= minBags) pick(Number(t));
                }}
                onBlur={() => { if (typing && Number(typing) < minBags) pick(minBags); setTyping(null); }}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } }}
                className="tnum w-[3.4ch] rounded-2xl border-2 border-[var(--line-strong)] bg-transparent py-1 text-center font-[family-name:var(--font-display)] !text-[min(3.75rem,15vw)] font-extrabold leading-none focus:border-[var(--ink)] focus:outline-none"
              />
              <span className="mt-1 block text-lg font-medium text-[var(--ink-soft)]">bags</span>
            </label>
            <button type="button" aria-label="One bag more" {...stepper(1)} className={ROUND + " touch-none"}>+</button>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2">
            {([["Small", sizes[0]], ["Medium", sizes[1]], ["Large", sizes[2]]] as const).map(([label, n]) => (
              <label key={label} className={CHIP + " rounded-2xl! leading-tight"}>
                <input type="radio" name="size" className="sr-only" checked={bags === n} onChange={() => pick(n)} />
                <span className="block">{label}</span>
                <span className="block text-lg font-bold">{n}</span>
              </label>
            ))}
          </div>

          <details className="mt-3">
            <summary className="cursor-pointer rounded-full border-2 border-[var(--line-strong)] py-2.5 text-center text-base font-medium text-[var(--clay-deep)]">Not sure how many? Measure it</summary>
            <div className="mt-3 rounded-2xl bg-[var(--paper-warm)] p-4 text-left">
              <p className="text-base text-[var(--ink-soft)]">Measure a bed in feet. We&apos;ll do the math.</p>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <label className="text-base text-[var(--ink-soft)]">Feet long
                  <input inputMode="numeric" value={long} onChange={(e) => measure(e.target.value.replace(/\D/g, ""), wide)} className="mt-1 w-full rounded-lg border-2 border-[var(--line-strong)] px-3 py-2.5 !text-lg text-[var(--ink)]" />
                </label>
                <label className="text-base text-[var(--ink-soft)]">Feet wide
                  <input inputMode="numeric" value={wide} onChange={(e) => measure(long, e.target.value.replace(/\D/g, ""))} className="mt-1 w-full rounded-lg border-2 border-[var(--line-strong)] px-3 py-2.5 !text-lg text-[var(--ink)]" />
                </label>
              </div>
              <p className="mt-3 text-base text-[var(--ink-soft)]">
                More than one bed? Add them up, or <TextUs className="font-medium text-[var(--clay-deep)] underline underline-offset-4">text us a photo</TextUs> and we&apos;ll count for you.
              </p>
            </div>
          </details>

          <p className="mt-5 border-t border-[var(--line)] pt-5 text-center">
            <span className="tnum font-[family-name:var(--font-display)] text-5xl font-extrabold text-[var(--clay-deep)]">{usd(total)}</span>
            <span className="mt-1 block text-lg text-[var(--ink-soft)]">delivered and spread. That&apos;s everything.</span>
          </p>

          <fieldset className="mt-5">
            <legend className="mb-2 text-lg font-medium">When do you want it?</legend>
            <div className="grid grid-cols-4 gap-2">
              {months.map((m) => (
                <label key={m} className={CHIP}>
                  <input type="radio" name="when" className="sr-only" checked={when === m} onChange={() => setWhen(m)} />
                  {m}
                </label>
              ))}
            </div>
          </fieldset>
        </>
      ) : (
        <>
          <p className="mt-5 text-[var(--ink-soft)]">Gravel, river rock, decomposed granite, all of it. Show us the spot and we&apos;ll text you a price.</p>

          <div className="mt-4 flex flex-wrap gap-3">
            {shots.map((s) => (
              <div key={s.id} className="relative h-20 w-20 overflow-hidden rounded-xl border border-[var(--line)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={s.preview} alt="Your photo" className="h-full w-full object-cover" />
                {s.state !== "done" && <span className="absolute inset-0 flex items-center justify-center bg-black/40 text-xs text-white">{s.state === "uploading" ? "…" : "failed"}</span>}
              </div>
            ))}
            {shots.length < MAX_PHOTOS && (
              <button type="button" onClick={() => fileInput.current?.click()} className={"rounded-xl border-2 border-dashed border-[var(--ink)] font-medium " + (shots.length ? "h-20 w-20 text-2xl" : "w-full py-4 text-lg")}>
                {shots.length ? "+" : "+ Add a photo"}
              </button>
            )}
          </div>
          <input ref={fileInput} type="file" accept="image/*" multiple className="hidden" onChange={(e) => addFiles(e.target.files)} />

          <label className="mt-3 flex min-h-12 cursor-pointer items-center gap-3 text-lg">
            <input type="checkbox" checked={visit} onChange={(e) => setVisit(e.target.checked)} className="h-6 w-6 shrink-0 accent-[var(--ink)]" />
            <span>Or come measure it for me (free)</span>
          </label>
        </>
      )}

      <label htmlFor="os-phone" className="mb-1.5 mt-5 block text-lg font-medium">Your cell phone number</label>
      <input id="os-phone" name="phone" type="tel" required autoComplete="tel" className="w-full rounded-xl border-2 border-[var(--ink-soft)] px-4 py-3.5 !text-xl focus:border-[var(--ink)] focus:outline-none" />

      <button disabled={pending || uploading} className="mt-3 w-full rounded-full bg-[var(--clay-deep)] py-4 text-xl font-semibold text-white disabled:opacity-50">
        {pending ? "Sending…" : uploading ? "Photo uploading…" : mode === "mulch" ? "Text me to set it up" : "Text me a price"}
      </button>
      {error && <p role="alert" className="mt-2 text-center text-base font-medium text-[var(--danger)]">{error}</p>}
      <a href={"tel:" + PHONE} className="mt-3 block w-full rounded-full border-2 border-[var(--ink)] py-3.5 text-center text-lg font-semibold">
        Or call {PHONE}
      </a>
      <p className="mt-3 text-center text-base text-[var(--ink-soft)]">
        No payment now.{mode === "mulch" ? ` ${minBags} bag minimum.` : ""}
      </p>
    </form>
  );
}
