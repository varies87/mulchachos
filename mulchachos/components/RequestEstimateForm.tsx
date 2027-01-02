"use client";
import { ROCK_PRICE_NOTE, amountLabel, billingNote } from "@/lib/pricing";

import { useRef, useState, useTransition } from "react";
import { submitEstimateRequest } from "@/app/request-estimate/actions";
import { money } from "@/lib/pricing";
import { PHONE } from "./SiteHeader";
import { count, track } from "@/lib/pixel";
import TextUs from "./TextUs";

const FIELD =
  "w-full rounded-lg border border-[var(--line)] px-3 py-2.5 " +
  "focus:border-[var(--clay)] focus:outline-none";
const LABEL = "mb-1.5 block text-sm text-[var(--muted)]";
const MONO = "font-[family-name:var(--font-mono)]";
const BTN =
  "rounded-full bg-[var(--clay)] px-6 py-3 font-medium text-white " +
  "hover:bg-[var(--clay-deep)] disabled:opacity-50";

const MAX_PHOTOS = 8;
const MAX_BYTES = 15 * 1024 * 1024; // 15 MB per photo

type Shot = {
  id: string;
  name: string;
  preview: string;
  path?: string;
  state: "uploading" | "done" | "error";
};

interface Summary {
  materialName: string;
  category: string;
  yards: number;
  /** Null for rock: we text the price instead of showing it. */
  total: number | null;
  /** Weed fabric picked. Its price is texted, never shown. */
  fabric: boolean;
  note: string;
}

interface Record {
  material_slug: string;
  material_name: string;
  square_feet: number;
  depth_inches: number;
  weed_fabric: boolean;
  limited_access: boolean;
  estimated_total: number;
  quote_note: string;
  zip: string;
  beds: string; // e.g. 40x6_20x8, same format as the quote link
}

export default function RequestEstimateForm({
  summary,
  record,
  defaultVisit = false,
  quick = false,
}: {
  summary: Summary | null;
  record: Record;
  /** Preselect "come measure" (arriving from a free on-site estimate link). */
  defaultVisit?: boolean;
  /** Home page version: phone and photos first, the rest tucked away. */
  quick?: boolean;
}) {
  // A free on-site estimate: a Mulchacho comes out and measures instead of
  // (or to double-check) the customer's own numbers.
  const [visit, setVisit] = useState(defaultVisit);
  const [shots, setShots] = useState<Shot[]>([]);
  const [need, setNeed] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const fileInput = useRef<HTMLInputElement>(null);

  const uploading = shots.some((s) => s.state === "uploading");

  async function addFiles(list: FileList | null) {
    if (!list) return;
    const room = MAX_PHOTOS - shots.length;
    const files = Array.from(list).slice(0, Math.max(0, room));
    if (files.length < list.length) {
      setError(`Up to ${MAX_PHOTOS} photos. We used the first ${room}.`);
    }

    // Loaded only when someone adds a photo, so the page itself stays light.
    const { supabaseBrowser } = await import("@/lib/supabase-browser");
    for (const file of files) {
      if (!file.type.startsWith("image/") || file.size > MAX_BYTES) {
        setError("Photos only, up to 15 MB each.");
        continue;
      }
      const id = crypto.randomUUID();
      const preview = URL.createObjectURL(file);
      setShots((prev) => [...prev, { id, name: file.name, preview, state: "uploading" }]);

      const ext = file.name.split(".").pop()?.toLowerCase() ?? "jpg";
      const path = `requests/${id}.${ext}`;
      const { error: upErr } = await supabaseBrowser()
        .storage.from("estimate-photos")
        .upload(path, file, { contentType: file.type, upsert: false });

      setShots((prev) =>
        prev.map((s) =>
          s.id === id
            ? { ...s, state: upErr ? "error" : "done", path: upErr ? undefined : path }
            : s
        )
      );
    }
    if (fileInput.current) fileInput.current.value = "";
  }

  function removeShot(id: string) {
    setShots((prev) => {
      const gone = prev.find((s) => s.id === id);
      if (gone) URL.revokeObjectURL(gone.preview);
      return prev.filter((s) => s.id !== id);
    });
  }

  function submit(formData: FormData) {
    const paths = shots.filter((s) => s.state === "done" && s.path).map((s) => s.path!);
    // The quick form's one-tap answer travels in the notes, so it shows up wherever notes do.
    if (need) formData.set("notes", [`Needs: ${need}`, String(formData.get("notes") ?? "").trim()].filter(Boolean).join("\n"));
    formData.set("photo_paths", JSON.stringify(paths));
    // One ID for both the browser pixel and the server's Conversions API
    // event, so Meta counts this lead once.
    const eventId = crypto.randomUUID();
    formData.set("event_id", eventId);
    formData.set("page_url", window.location.href);
    start(async () => {
      const res = await submitEstimateRequest(formData);
      if (res?.error) setError(res.error);
      else {
        setError("");
        setSent(true);
        // Tells Meta an ad click turned into a job request. Material type
        // only; no name, contact, address, or price.
        track("Lead", summary ? { content_category: summary.category } : undefined, eventId);
        count("Request sent");
      }
    });
  }

  if (sent) {
    const noPhotos = shots.length === 0;
    return (
      <div className="rounded-xl border border-[var(--line)] bg-[var(--paper-warm)] p-6">
        <h2 className="text-2xl font-extrabold">Got it. Thanks!</h2>
        <p className="mt-3 text-[var(--ink-soft)]">
          {visit
            ? "We'll text you within a day to set a time for a Mulchacho to come measure. "
            : "We'll text you within a day. "}
          It&apos;ll come from {PHONE}. Nothing is booked or charged.
        </p>
        {noPhotos && !visit && (
          <>
            <p className="mt-4 font-medium">Want a price faster? Text us a few photos of your beds.</p>
            <TextUs className="mt-3 inline-block rounded-full bg-[var(--clay)] px-6 py-3 font-medium text-white">Text us photos</TextUs>
          </>
        )}
      </div>
    );
  }

  // Uploaded to storage as they are picked, previewed locally.
  const photoPicker = (
      <div>
        <label className={LABEL}>{quick ? "Photos of your beds (optional)" : "Photos (optional)"}</label>

        <div className="flex flex-wrap gap-3">
          {shots.map((s) => (
            <div key={s.id} className="relative h-24 w-24 overflow-hidden rounded-lg border border-[var(--line)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={s.preview} alt={s.name} className="h-full w-full object-cover" />
              {s.state !== "done" && (
                <span className="absolute inset-0 flex items-center justify-center bg-black/40 text-xs text-white">
                  {s.state === "uploading" ? "…" : "failed"}
                </span>
              )}
              <button type="button" onClick={() => removeShot(s.id)} aria-label={`Remove ${s.name}`} className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-xs text-white">
                ×
              </button>
            </div>
          ))}

          {shots.length === 0 ? (
            // Nothing picked yet: one big, obvious button (opens the camera or photo library on a phone).
            <button type="button" onClick={() => fileInput.current?.click()} className={"flex w-full items-center justify-center rounded-lg border-2 border-dashed border-[var(--clay)] bg-[var(--paper-warm)] px-4 text-[var(--clay)] hover:bg-[var(--paper-deep)] " + (quick ? "gap-2 py-3" : "flex-col py-6")}>
              <span className={quick ? "text-2xl leading-none" : "text-3xl leading-none"}>+</span>
              <span className={"text-lg font-medium" + (quick ? "" : " mt-1")}>Add photos</span>
            </button>
          ) : shots.length < MAX_PHOTOS && (
            <button type="button" onClick={() => fileInput.current?.click()} className="flex h-24 w-24 flex-col items-center justify-center rounded-lg border border-dashed border-[var(--line-strong)] text-sm text-[var(--muted)] hover:border-[var(--clay)] hover:text-[var(--clay)]">
              <span className="text-xl leading-none">+</span>
              <span className="mt-1">Add</span>
            </button>
          )}
        </div>

        <input ref={fileInput} type="file" accept="image/*" multiple className="hidden" onChange={(e) => addFiles(e.target.files)} />
      </div>
  );

  const extras = (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className={LABEL} htmlFor="re-name">Name (optional)</label>
          <input id="re-name" name="name" className={FIELD} autoComplete="name" />
        </div>
        <div>
          <label className={LABEL} htmlFor="re-address">Address (helps us price it)</label>
          <input id="re-address" name="address" className={FIELD} autoComplete="street-address" placeholder="Street, Dallas" />
        </div>
      </div>
      <div>
        <label className={LABEL} htmlFor="re-email">Email (optional)</label>
        <input id="re-email" name="email" type="email" className={FIELD} autoComplete="email" />
      </div>
      <div>
        <label className={LABEL} htmlFor="re-notes">Notes (optional)</label>
        <textarea id="re-notes" name="notes" rows={2} className={FIELD} />
      </div>
    </>
  );

  // Never pre-ticked. The wording is the permission, so keep the whole sentence.
  const reminders = (
      <label className="flex items-start gap-3">
        <input type="checkbox" name="text_ok" value="1" className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--clay)]" />
        <span>
          Text me mulch reminders (optional)
          <span className="mt-0.5 block text-xs leading-relaxed text-[var(--muted)]">
            Preston Hollow Mulchachos may send up to 4 automated marketing texts a year to this number. You don&apos;t need to agree to buy anything. Message and data rates may apply. Reply STOP to end.
          </span>
        </span>
      </label>
  );

  return (
    <form data-estimate-form action={submit} className={quick ? "space-y-5" : "space-y-8"}>
      {/* Carried-forward estimate, shown back to the customer and sent along. */}
      {summary && (
        <div className="rounded-xl border border-[var(--line)] bg-[var(--paper-warm)] p-5">
          <p className={MONO + " text-xs uppercase tracking-widest text-[var(--muted)]"}>
            Your estimate
          </p>
          <p className="mt-2 text-lg font-semibold">
            {amountLabel(summary.category, summary.yards)} of {summary.materialName.toLowerCase()}
          </p>
          {summary.total != null ? (
            <>
              <p className={"tnum mt-1 text-2xl font-extrabold " + MONO}>
                about {money(summary.total)}
              </p>
              {summary.fabric && (
                <p className="mt-1 text-sm text-[var(--ink-soft)]">
                  Plus weed fabric. We&apos;ll text you that price.
                </p>
              )}
            </>
          ) : (
            <p className="mt-1 text-[var(--ink-soft)]">{ROCK_PRICE_NOTE}</p>
          )}
          <p className="mt-2 text-sm text-[var(--ink-soft)]">
            {billingNote(summary.category)} Change anything?{" "}
            <a href="/estimate" className="font-medium text-[var(--clay)]">
              Edit your estimate
            </a>
            .
          </p>
        </div>
      )}

      <input type="hidden" name="material_slug" value={record.material_slug} />
      <input type="hidden" name="material_name" value={record.material_name} />
      <input type="hidden" name="square_feet" value={record.square_feet || ""} />
      <input type="hidden" name="depth_inches" value={record.depth_inches} />
      <input type="hidden" name="weed_fabric" value={record.weed_fabric ? "1" : "0"} />
      <input type="hidden" name="limited_access" value={record.limited_access ? "1" : "0"} />
      <input type="hidden" name="estimated_total" value={record.estimated_total || ""} />
      <input type="hidden" name="quote_note" value={record.quote_note} />
      <input type="hidden" name="beds" value={record.beds} />
      <input type="hidden" name="site_visit" value={visit ? "1" : "0"} />

      {!summary && !quick && (
        <TextUs className="flex items-center justify-between gap-3 rounded-lg border border-[var(--line)] bg-[var(--paper-warm)] px-4 py-3">
          <span className="font-medium">Prefer to text?</span>
          <span className="shrink-0 rounded-full bg-[var(--clay)] px-4 py-2 text-sm font-medium text-white">
            Text us
          </span>
        </TextUs>
      )}


      {!quick && photoPicker}

      <input type="hidden" name="zip" value={record.zip} />

      {quick ? (
        <>
          <div>
            <label className={LABEL} htmlFor="re-phone">Your phone number, so we can text you</label>
            <input id="re-phone" name="phone" type="tel" required className={FIELD} autoComplete="tel" placeholder="214-555-0100" />
          </div>
          <fieldset>
            <legend className={LABEL}>What do you need?</legend>
            <div className="grid grid-cols-3 gap-2">
              {["Rock", "Mulch", "Not sure"].map((n) => (
                <label key={n} className="cursor-pointer rounded-lg border border-[var(--line-strong)] py-2.5 text-center font-medium has-checked:border-[var(--clay-deep)] has-checked:bg-[var(--clay-deep)] has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-[var(--clay)]">
                  <input type="radio" name="need" checked={need === n} onChange={() => setNeed(n)} className="sr-only" />
                  {n}
                </label>
              ))}
            </div>
          </fieldset>
          {photoPicker}
          <details>
            <summary className="cursor-pointer text-sm font-medium text-[var(--clay)]">Add your name, address, or a note</summary>
            <div className="mt-4 space-y-4">{extras}{reminders}</div>
          </details>
        </>
      ) : (
        <>
          <div>
            <label className={LABEL} htmlFor="re-phone">Phone</label>
            <input id="re-phone" name="phone" type="tel" required className={FIELD} autoComplete="tel" placeholder="214-555-0100" />
          </div>
          {extras}
        </>
      )}

      <label className="flex items-center gap-3">
        <input type="checkbox" checked={visit} onChange={(e) => setVisit(e.target.checked)} className="h-5 w-5 shrink-0 accent-[var(--clay)]" />
        <span>Come measure it for me (free)</span>
      </label>

      {!quick && reminders}

      <div className="flex flex-wrap items-center gap-4">
        <button disabled={pending || uploading} className={BTN + (quick ? " w-full py-4 text-lg" : "")}>
          {pending ? "Sending…" : uploading ? "Photos uploading…" : quick ? "Get my free estimate" : "Send my request"}
        </button>
        <a href={"tel:" + PHONE} className={"text-sm font-medium text-[var(--clay)]" + (quick ? " w-full text-center" : "")}>
          or call {PHONE}
        </a>
        {error && <span className="text-sm text-[var(--danger)]">{error}</span>}
      </div>
    </form>
  );
}
