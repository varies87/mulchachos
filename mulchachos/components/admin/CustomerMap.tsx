"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Map as LibreMap, Marker } from "maplibre-gl";
import { placePins } from "@/app/admin/map-actions";
import { money } from "@/lib/tracker";

export interface Pin { id: string; name: string; address: string; lat: number; lng: number; jobs: number; spent: number; last: string | null; mulch: boolean; rock: boolean }
export interface Area { name: string; houses: number; sales: number; lat: number; lng: number }

const FILTERS = [
  { id: "all", label: "All", test: () => true },
  { id: "mulch", label: "Mulch", test: (p: Pin) => p.mulch },
  { id: "rock", label: "Rock", test: (p: Pin) => p.rock },
  { id: "repeat", label: "Came back", test: (p: Pin) => p.jobs > 1 },
] as const;
type FilterId = (typeof FILTERS)[number]["id"];

const MULCH = "#F2B33D";
const ROCK = "#7FB6E6";
const OTHER = "#92989C";
const color = (p: Pin) => (p.rock ? ROCK : p.mulch ? MULCH : OTHER);

function pinElement(p: Pin) {
  const el = document.createElement("button");
  el.type = "button";
  el.setAttribute("aria-label", `${p.name}, ${p.address}`);
  el.style.cssText = "width:18px;height:24px;padding:0;border:0;background:none;cursor:pointer";
  el.innerHTML = `<svg width="18" height="24" viewBox="0 0 18 24" aria-hidden="true"><path d="M9 23.2C9 23.2 1 14 1 8.8a8 8 0 1 1 16 0C17 14 9 23.2 9 23.2Z" fill="${color(p)}" stroke="#0E0F10" stroke-width="1.3"/><circle cx="9" cy="8.8" r="2.9" fill="#0E0F10"/></svg>`;
  return el;
}

/** Built with text nodes only, so a name can never be read as code. */
function card(p: Pin) {
  const box = document.createElement("div");
  const add = (text: string, css: string) => { const d = document.createElement("div"); d.textContent = text; d.style.cssText = css; box.append(d); };
  add(p.name, "font-weight:700;font-size:15px");
  add(p.address, "color:#C5C9CB;font-size:13px;margin-top:2px");
  const when = p.last ? new Date(p.last + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" }) : null;
  add([`${p.jobs} ${p.jobs === 1 ? "job" : "jobs"}`, p.spent ? money(p.spent) : null, when && `last ${when}`].filter(Boolean).join(" · "), "color:#C5C9CB;font-size:13px;margin-top:2px");
  const a = document.createElement("a");
  a.href = `/admin/clients/${p.id}`;
  a.textContent = "Open";
  a.style.cssText = "display:inline-block;margin-top:8px;padding:7px 14px;border-radius:8px;background:#F3F4F4;color:#0E0F10;font-size:13px;font-weight:600";
  box.append(a);
  return box;
}

export default function CustomerMap({ pins, areas, waiting }: { pins: Pin[]; areas: Area[]; waiting: boolean }) {
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<LibreMap | null>(null);
  const marks = useRef<{ pin: Pin; marker: Marker }[]>([]);
  const [filter, setFilter] = useState<FilterId>("all");
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const shown = pins.filter(FILTERS.find((f) => f.id === filter)!.test);

  useEffect(() => {
    let gone = false;
    // The map code is big, so it loads here only, never on the other pages.
    import("maplibre-gl").then(({ default: gl }) => {
      if (gone || !box.current) return;
      const m = new gl.Map({
        container: box.current, style: "https://tiles.openfreemap.org/styles/dark",
        center: [-96.82, 32.89], zoom: 10.4, minZoom: 8, maxZoom: 18, dragRotate: false, pitchWithRotate: false, touchPitch: false,
        cooperativeGestures: true, attributionControl: { compact: true },
      });
      m.touchZoomRotate.disableRotation();
      m.addControl(new gl.NavigationControl({ showCompass: false }), "top-right");
      map.current = m;
      setReady(true);
    }).catch(() => setFailed(true));
    return () => { gone = true; map.current?.remove(); map.current = null; marks.current = []; };
  }, []);

  useEffect(() => {
    if (!ready || !map.current) return;
    const m = map.current;
    let gone = false;
    import("maplibre-gl").then(({ default: gl }) => {
      if (gone) return;
      marks.current.forEach((x) => x.marker.remove());
      // North to south, so nearer pins sit in front.
      marks.current = [...pins].sort((a, b) => b.lat - a.lat).map((pin) => ({
        pin,
        marker: new gl.Marker({ element: pinElement(pin), anchor: "bottom" }).setLngLat([pin.lng, pin.lat])
          .setPopup(new gl.Popup({ offset: 24, closeButton: false, maxWidth: "260px", className: "customer-pop" }).setDOMContent(card(pin))).addTo(m),
      }));
      const test = FILTERS.find((f) => f.id === filter)!.test;
      marks.current.forEach((x) => { x.marker.getElement().style.display = test(x.pin) ? "" : "none"; });
    });
    return () => { gone = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, pins]);

  useEffect(() => {
    const test = FILTERS.find((f) => f.id === filter)!.test;
    marks.current.forEach((x) => { x.marker.getElement().style.display = test(x.pin) ? "" : "none"; });
  }, [filter]);

  // New or edited addresses get their pin the next time the map is opened.
  const asked = useRef(false);
  useEffect(() => {
    if (!waiting || asked.current) return;
    asked.current = true;
    placePins().then((n) => { if (n) router.refresh(); }).catch(() => {});
  }, [waiting, router]);

  const go = (a: Area) => {
    map.current?.flyTo({ center: [a.lng, a.lat], zoom: 13 });
    box.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  };
  const most = Math.max(1, ...areas.map((a) => a.houses));

  return (
    <>
      <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Show">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)} className={"flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm " + (filter === f.id ? "bg-[var(--ink)] font-semibold text-[var(--paper)]" : "border border-[var(--line-strong)]")}>
            {(f.id === "mulch" || f.id === "rock") && <i className="h-2.5 w-2.5 rounded-full" style={{ background: f.id === "mulch" ? MULCH : ROCK }} />}
            {f.label}
          </button>
        ))}
      </div>
      <div className="relative mt-4 overflow-hidden rounded-xl border border-[var(--line)]">
        <div ref={box} className="h-[58vh] min-h-[380px] w-full bg-[var(--paper-warm)]" />
        <p className="pointer-events-none absolute left-3 top-3 rounded-lg bg-[var(--paper)]/85 px-3 py-1.5 text-sm font-semibold">{shown.length} houses</p>
        {failed && <p className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-[var(--muted)]">The map didn&apos;t load. Check your connection and reopen this page.</p>}
      </div>

      <h2 className="mt-9">Where they come from</h2>
      <p className="mt-1 text-sm text-[var(--muted)]">Tap an area to zoom in.</p>
      <ul className="mt-3 divide-y divide-[var(--line)] overflow-hidden rounded-xl border border-[var(--line)]">
        {areas.map((a) => (
          <li key={a.name}>
            <button type="button" onClick={() => go(a)} className="block w-full px-4 py-3 text-left hover:bg-[var(--paper-deep)]">
              <span className="flex items-baseline justify-between gap-3">
                <span className="font-medium">{a.name}</span>
                <span className="shrink-0 text-sm text-[var(--muted)]">{a.houses} {a.houses === 1 ? "house" : "houses"} · {money(a.sales)}</span>
              </span>
              <span className="mt-2 block h-1 rounded-full" style={{ width: `${(a.houses / most) * 100}%`, background: MULCH }} />
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
