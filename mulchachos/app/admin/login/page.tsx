"use client";

import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase-browser";

export default function AdminLogin() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [message, setMessage] = useState("");
  const [code, setCode] = useState("");
  const [verifying, setVerifying] = useState(false);

  // The sign-in link sends you back here with ?error= if it didn't work.
  useEffect(() => {
    const err = new URLSearchParams(window.location.search).get("error");
    if (err) {
      setState("error");
      setMessage(err);
    }
  }, []);

  async function send() {
    if (!email.includes("@")) {
      setState("error");
      setMessage("Enter a valid email address.");
      return;
    }
    setState("sending");
    const { error } = await supabaseBrowser().auth.signInWithOtp({
      email,
      options: { emailRedirectTo: `${window.location.origin}/admin/auth/callback` },
    });
    if (error) {
      setState("error");
      setMessage(error.message);
    } else {
      setState("sent");
    }
  }

  // Typing the emailed code keeps the sign-in inside this window. A link from
  // an email opens in Safari, which doesn't share a login with a Home Screen app.
  async function verify() {
    const token = code.replace(/\s/g, "");
    if (token.length < 6) {
      setState("error");
      setMessage("Enter the code from the email.");
      return;
    }
    setVerifying(true);
    const { error } = await supabaseBrowser().auth.verifyOtp({ email, token, type: "email" });
    setVerifying(false);
    if (error) {
      setState("error");
      setMessage("That code didn't work. It may have expired. Send a new one.");
    } else {
      window.location.href = "/admin/today";
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-6">
      <h1 className="font-[family-name:var(--font-display)] text-3xl font-extrabold tracking-tight">
        Admin sign in
      </h1>

      {state === "sent" || (state === "error" && code !== "") ? (
        <>
          <p className="mt-5 leading-relaxed text-[var(--muted)]">
            Check {email} for a sign-in code and type it below. It expires in an hour.
          </p>
          <input type="text" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => e.key === "Enter" && verify()} placeholder="Code from the email" className="mt-6 w-full rounded-sm border border-[var(--line)] bg-[var(--paper)] px-3 py-2.5 font-[family-name:var(--font-mono)] text-sm tracking-widest focus:border-[var(--clay)] focus:outline-none" />
          <button onClick={verify} disabled={verifying} className="mt-3 rounded-sm bg-[var(--clay)] px-5 py-3 font-medium text-white disabled:opacity-50">
            {verifying ? "Checking…" : "Sign in"}
          </button>
          {state === "error" && (
            <p className="mt-3 text-sm text-[var(--danger)]">{message}</p>
          )}
        </>
      ) : (
        <>
          <p className="mt-3 text-[var(--muted)]">
            We email a one-time code. No password to remember or leak.
          </p>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()} placeholder="you@prestonhollowmulchachos.com" autoComplete="email" className="mt-6 w-full rounded-sm border border-[var(--line)] bg-[var(--paper)] px-3 py-2.5 font-[family-name:var(--font-mono)] text-sm focus:border-[var(--clay)] focus:outline-none" />
          <button onClick={send} disabled={state === "sending"} className="mt-3 rounded-sm bg-[var(--clay)] px-5 py-3 font-medium text-white disabled:opacity-50">
            {state === "sending" ? "Sending…" : "Email me a code"}
          </button>
          {state === "error" && (
            <p className="mt-3 text-sm text-[var(--danger)]">{message}</p>
          )}
        </>
      )}
    </main>
  );
}
