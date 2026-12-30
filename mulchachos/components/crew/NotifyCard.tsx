"use client";

import { useCallback, useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase-browser";

type State = "hidden" | "ask" | "blocked" | "on";

const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

/** Asks him to allow notifications until they're on. On an iPhone this only works from the home screen icon. */
export default function NotifyCard({ crewKey, pushKey }: { crewKey: string; pushKey: string | null }) {
  const [state, setState] = useState<State>("hidden");
  const [iphone, setIphone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const signUp = useCallback(async () => {
    const reg = await navigator.serviceWorker.register("/crew-sw.js", { scope: `/crew/${crewKey}` });
    // Wait for this link's own worker. navigator.serviceWorker.ready can hang on the very first visit.
    const sw = reg.active ?? reg.waiting ?? reg.installing;
    if (sw && sw.state !== "activated") await new Promise<void>((ok) => { sw.addEventListener("statechange", () => { if (sw.state === "activated") ok(); }); setTimeout(ok, 8000); });
    const want = bytes(pushKey!);
    let sub = await reg.pushManager.getSubscription();
    const old = sub?.options.applicationServerKey;
    if (sub && old && new Uint8Array(old).join() !== want.join()) { await sub.unsubscribe(); sub = null; }
    sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: want });
    const j = sub.toJSON();
    const { data } = await supabaseBrowser().rpc("crew_push_save", { k: crewKey, p_endpoint: j.endpoint, p_p256dh: j.keys?.p256dh, p_auth: j.keys?.auth });
    if (!data) throw new Error("not saved");
    return reg;
  }, [crewKey, pushKey]);

  useEffect(() => {
    if (!pushKey || !("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return;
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
  }, [pushKey, signUp]);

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
        await reg.showNotification("You're set.", { body: "New jobs will show up like this.", icon: "/icon.png" }).catch(() => {});
      }
    } catch { setErr("That didn't work. Check your signal and try again."); }
    setBusy(false);
  }

  if (state === "hidden") return null;
  if (state === "on") return <p role="status" className="mt-5 rounded-2xl bg-[var(--success-bg)] p-5 text-lg font-semibold text-[var(--success)]">Notifications are on. You&apos;ll hear about new jobs.</p>;
  return (
    <section className="mt-5 rounded-2xl border-2 border-[var(--clay)] p-5">
      {state === "ask" ? (
        <>
          <h2 className="text-xl font-bold">Turn on notifications</h2>
          <p className="mt-1 text-lg text-[var(--ink-soft)]">Your phone will tell you when Harrison gives you a job or changes the time.</p>
          <p className="mt-3 text-lg">Tap the button, then tap <b>Allow</b>.</p>
          {err && <p role="alert" className="mt-3 font-medium text-[var(--danger)]">{err}</p>}
          <button type="button" disabled={busy} onClick={turnOn} className="mt-4 w-full rounded-xl bg-[var(--clay)] px-5 py-4 text-lg font-semibold text-white disabled:opacity-60">{busy ? "Turning on…" : "Turn on notifications"}</button>
        </>
      ) : (
        <>
          <h2 className="text-xl font-bold">Notifications are blocked</h2>
          <p className="mt-1 text-lg text-[var(--ink-soft)]">You won&apos;t hear about new jobs until you turn them on.</p>
          <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-lg">
            {iphone ? (
              <><li>Open <b>Settings</b>, then <b>Notifications</b>.</li><li>Tap <b>Mulchachos</b>.</li><li>Turn on <b>Allow Notifications</b>, then come back here.</li></>
            ) : (
              <><li>Hold down the Mulchachos icon and tap <b>App info</b>.</li><li>Tap <b>Notifications</b> and turn them on.</li><li>Come back here.</li></>
            )}
          </ol>
        </>
      )}
    </section>
  );
}
