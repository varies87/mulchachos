"use client";

import { useCallback, useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase-browser";
import { saveAdminPhone } from "@/app/admin/crew-actions";

type State = "hidden" | "ask" | "blocked" | "on";

const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

/**
 * Asks for notifications until they're on. On an iPhone this only works from the
 * home screen icon. With no crewKey it is Harrison's own card, which he can hide.
 */
export default function NotifyCard({ crewKey, pushKey }: { crewKey?: string; pushKey: string | null }) {
  const scope = crewKey ? `/crew/${crewKey}` : "/admin";
  const [state, setState] = useState<State>("hidden");
  const [iphone, setIphone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const signUp = useCallback(async () => {
    const reg = await navigator.serviceWorker.register("/crew-sw.js", { scope });
    // Wait for this link's own worker. navigator.serviceWorker.ready can hang on the very first visit.
    const sw = reg.active ?? reg.waiting ?? reg.installing;
    if (sw && sw.state !== "activated") await new Promise<void>((ok) => { sw.addEventListener("statechange", () => { if (sw.state === "activated") ok(); }); setTimeout(ok, 8000); });
    const want = bytes(pushKey!);
    let sub = await reg.pushManager.getSubscription();
    const old = sub?.options.applicationServerKey;
    if (sub && old && new Uint8Array(old).join() !== want.join()) { await sub.unsubscribe(); sub = null; }
    sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: want });
    const j = sub.toJSON();
    const saved = crewKey
      ? (await supabaseBrowser().rpc("crew_push_save", { k: crewKey, p_endpoint: j.endpoint, p_p256dh: j.keys?.p256dh, p_auth: j.keys?.auth })).data
      : await saveAdminPhone({ endpoint: j.endpoint ?? "", p256dh: j.keys?.p256dh ?? "", auth: j.keys?.auth ?? "" });
    if (!saved) throw new Error("not saved");
    return reg;
  }, [crewKey, pushKey, scope]);

  useEffect(() => {
    if (!pushKey || !("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return;
    try { if (!crewKey && localStorage.getItem("admin-notify") === "hide" && Notification.permission !== "granted") return; } catch { /* private mode */ }
    const check = () => {
      setIphone(/iPhone|iPad|iPod/.test(navigator.userAgent));
      if (Notification.permission === "denied") setState("blocked");
      else if (Notification.permission === "default") setState("ask");
      // Already allowed: quietly make sure this phone is still signed up.
      else signUp().then(() => setState((s) => (s === "on" ? s : "hidden"))).catch(() => setState("ask"));
    };
    check();
    // He may come back from Settings after turning them on.
    const back = () => { if (document.visibilityState === "visible") check(); };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [crewKey, pushKey, signUp]);

  async function turnOn() {
    setErr("");
    setBusy(true);
    try {
      const answer = await Notification.requestPermission();
      if (answer === "denied") setState("blocked");
      else if (answer !== "granted") setErr("Tap the button again, then tap Allow.");
      else {
        const reg = await signUp();
        setState("on");
        await reg.showNotification("You're set.", { body: crewKey ? "New jobs will show up like this." : "Crew updates will show up like this.", icon: "/icon.png" }).catch(() => {});
      }
    } catch { setErr("That didn't work. Check your signal and try again."); }
    setBusy(false);
  }

  if (state === "hidden") return null;
  if (state === "on") return <p role="status" className="mt-5 rounded-xl bg-[var(--success-bg)] p-4 font-medium text-[var(--success)]">Notifications are on. You&apos;ll hear {crewKey ? "about new jobs" : "from the crew"}.</p>;
  return (
    <section className="mt-5 rounded-xl border border-[var(--amber)] p-4">
      {state === "ask" ? (
        <>
          <h2 className="text-lg font-semibold">Turn on notifications</h2>
          <p className="mt-1 text-[var(--ink-soft)]">{crewKey ? "Your phone will tell you when Harrison gives you a job or changes the time, and remind you to clock in." : "Hear it right away when the crew finishes a job, or when someone can't make one."}</p>
          <p className="mt-3">Tap the button, then tap <b>Allow</b>.</p>
          {err && <p role="alert" className="mt-3 font-medium text-[var(--danger)]">{err}</p>}
          <button type="button" disabled={busy} onClick={turnOn} className="mt-4 w-full rounded-xl bg-[var(--clay)] px-5 py-3.5 font-semibold text-white disabled:opacity-60">{busy ? "Turning on…" : "Turn on notifications"}</button>
        </>
      ) : (
        <>
          <h2 className="text-lg font-semibold">Notifications are blocked</h2>
          <p className="mt-1 text-[var(--ink-soft)]">You won&apos;t hear {crewKey ? "about new jobs" : "from the crew"} until you turn them on.</p>
          <ol className="mt-3 list-decimal space-y-1.5 pl-5">
            {iphone ? (
              <><li>Open <b>Settings</b>, then <b>Notifications</b>.</li><li>Tap <b>Mulchachos</b>.</li><li>Turn on <b>Allow Notifications</b>, then come back here.</li></>
            ) : (
              <><li>Hold down the Mulchachos icon and tap <b>App info</b>.</li><li>Tap <b>Notifications</b> and turn them on.</li><li>Come back here.</li></>
            )}
          </ol>
        </>
      )}
      {!crewKey && <button type="button" onClick={() => { try { localStorage.setItem("admin-notify", "hide"); } catch { /* private mode */ } setState("hidden"); }} className="mt-2 min-h-11 text-sm text-[var(--muted)] underline underline-offset-4">Not on this device</button>}
    </section>
  );
}
