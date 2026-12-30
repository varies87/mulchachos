"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { crewOpened } from "@/app/crew/actions";

type Prompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
type Phone = "none" | "iphone" | "android" | "computer";

const box = "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--line-strong)] bg-white text-[#0A7AFF]";
const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** How to save the page as an app, for the phone he's holding. Gone once he opens it from the icon. */
export default function InstallCard({ crewKey }: { crewKey: string }) {
  const router = useRouter();
  const [phone, setPhone] = useState<Phone>("none");
  const [prompt, setPrompt] = useState<Prompt | null>(null);

  useEffect(() => {
    const home = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
    void crewOpened(crewKey, home);
    const ua = navigator.userAgent;
    let hidden = false;
    try { hidden = localStorage.getItem("crew-install") === "hide"; } catch { /* private mode */ }
    if (!home && !hidden) setPhone(/iPhone|iPad|iPod/.test(ua) ? "iphone" : /Android/.test(ua) ? "android" : "computer");

    const onPrompt = (e: Event) => { e.preventDefault(); setPrompt(e as Prompt); };
    const onDone = () => setPhone("none");
    // An app left open overnight should show today's jobs when he comes back to it.
    const onBack = () => { if (document.visibilityState === "visible") router.refresh(); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onDone);
    document.addEventListener("visibilitychange", onBack);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onDone);
      document.removeEventListener("visibilitychange", onBack);
    };
  }, [crewKey, router]);

  if (phone === "none") return null;
  const hide = () => { try { localStorage.setItem("crew-install", "hide"); } catch { /* private mode */ } setPhone("none"); };

  return (
    <section className="mt-5 rounded-2xl bg-[var(--paper-deep)] p-5">
      <h2 className="text-lg font-bold">{phone === "computer" ? "Open this on your phone" : "Put this on your home screen"}</h2>
      {phone === "computer" && <p className="mt-1 text-[var(--ink-soft)]">Tap the link from the text on your phone. It will show you how to save it.</p>}
      {phone === "android" && prompt && (
        <button onClick={async () => { await prompt.prompt(); if ((await prompt.userChoice).outcome === "accepted") setPhone("none"); setPrompt(null); }} className="mt-4 w-full rounded-xl bg-[var(--clay)] px-5 py-4 text-lg font-semibold text-white">
          Install
        </button>
      )}
      {phone === "android" && !prompt && (
        <ol className="mt-4 space-y-3">
          <Step n={1} icon={<svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor"><circle cx="12" cy="5" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="12" cy="19" r="1.8" /></svg>}>Tap the three dots at the top.</Step>
          <Step n={2} icon={<Plus />}>Tap <b>Add to Home screen</b>, then <b>Install</b> or <b>Add</b>.</Step>
        </ol>
      )}
      {phone === "iphone" && (
        <ol className="mt-4 space-y-3">
          <Step n={1} icon={<svg viewBox="0 0 24 24" className="h-5 w-5" {...stroke}><path d="M12 15V3.500M8.500 7 12 3.500 15.500 7M8 10.500H6V20.500h12V10.500h-2" /></svg>}>
            Tap <b>Share</b>. Don&apos;t see it? Tap <b>•••</b> first.
          </Step>
          <Step n={2} icon={<Plus />}>Scroll down and tap <b>Add to Home Screen</b>.</Step>
          <Step n={3} icon={<span className="text-sm font-semibold">Add</span>}>Tap <b>Add</b> at the top.</Step>
          <Step n={4} icon={<svg viewBox="0 0 24 24" className="h-5 w-5" {...stroke}><path d="M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 1.500h-15zM10 20.500h4" /></svg>}>Open it from your home screen and tap <b>Turn on notifications</b>, then <b>Allow</b>.</Step>
        </ol>
      )}
      <button onClick={hide} className="mt-3 min-h-11 text-[var(--ink-soft)] underline underline-offset-4">Not now</button>
    </section>
  );
}

const Plus = () => <svg viewBox="0 0 24 24" className="h-5 w-5" {...stroke}><rect x="4" y="4" width="16" height="16" rx="4" /><path d="M12 8.500v7M8.500 12h7" /></svg>;

function Step({ n, icon, children }: { n: number; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3">
      <span className="w-4 shrink-0 font-bold text-[var(--clay)]">{n}</span>
      <span className={box} aria-hidden="true">{icon}</span>
      <span>{children}</span>
    </li>
  );
}
