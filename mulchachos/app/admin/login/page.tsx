"use client";

import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase-browser";

export default function AdminLogin() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [message, setMessage] = useState("");
  const [code, setCode] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [mode, setMode] = useState<"password" | "code">("password");
  const [password, setPassword] = useState("");
  const [signing, setSigning] = useState(false);
  const [linkOnly, setLinkOnly] = useState(false);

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
    // Our own sender emails a code you can type here. If it can't, fall back to
    // Supabase's built-in email, which only has a link.
    let sent = false;
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/send-admin-code`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      });
      sent = res.ok;
    } catch {
      sent = false;
    }
    setLinkOnly(!sent);
    if (sent) {
      setState("sent");
      return;
    }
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

  async function signInWithPassword() {
    if (!email.includes("@") || password === "") {
      setState("error");
      setMessage("Enter your email and password.");
      return;
    }
    setSigning(true);
    const { error } = await supabaseBrowser().auth.signInWithPassword({ email, password });
    setSigning(false);
    if (error) {
      setState("error");
      setMessage("That email or password didn't work. Use the email code if you haven't set a password yet.");
    } else {
      window.location.href = "/admin/today";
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
    const { error } = await supabaseBrowser().auth.verifyOtp({ email: email.trim().toLowerCase(), token, type: "email" });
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

      {mode === "password" && state !== "sent" ? (
        <>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" autoComplete="username" className="mt-6 w-full rounded-sm border border-[var(--line)] bg-[var(--paper)] px-3 py-2.5 font-[family-name:var(--font-mono)] text-sm focus:border-[var(--clay)] focus:outline-none" />
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} onKeyDown={(e) => e.key === "Enter" && signInWithPassword()} placeholder="Password" autoComplete="current-password" className="mt-3 w-full rounded-sm border border-[var(--line)] bg-[var(--paper)] px-3 py-2.5 font-[family-name:var(--font-mono)] text-sm focus:border-[var(--clay)] focus:outline-none" />
          <button onClick={signInWithPassword} disabled={signing} className="mt-3 rounded-sm bg-[var(--clay)] px-5 py-3 font-medium text-white disabled:opacity-50">
            {signing ? "Signing in…" : "Sign in"}
          </button>
          {state === "error" && <p className="mt-3 text-sm text-[var(--danger)]">{message}</p>}
          <button onClick={() => { setMode("code"); setState("idle"); setMessage(""); }} className="mt-5 text-left text-sm text-[var(--muted)] underline underline-offset-4">
            No password yet? Use an email code
          </button>
        </>
      ) : state === "sent" || (state === "error" && code !== "") ? (
        <>
          <p className="mt-5 leading-relaxed text-[var(--muted)]">
            {linkOnly
              ? `We couldn't send a code, so ${email} got a sign-in link instead. It opens in your browser. To sign in here, use your password.`
              : `If ${email} is an admin, a code is on its way. Type it below. You can ask for a new one after a minute.`}
          </p>
          <input type="text" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => e.key === "Enter" && verify()} placeholder="Code from the email" className="mt-6 w-full rounded-sm border border-[var(--line)] bg-[var(--paper)] px-3 py-2.5 font-[family-name:var(--font-mono)] text-sm tracking-widest focus:border-[var(--clay)] focus:outline-none" />
          <button onClick={verify} disabled={verifying} className="mt-3 rounded-sm bg-[var(--clay)] px-5 py-3 font-medium text-white disabled:opacity-50">
            {verifying ? "Checking…" : "Sign in"}
          </button>
          <button onClick={() => { setMode("password"); setCode(""); setState("idle"); setMessage(""); }} className="mt-5 text-left text-sm text-[var(--muted)] underline underline-offset-4">
            Use a password instead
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
          <button onClick={() => { setMode("password"); setState("idle"); setMessage(""); }} className="mt-5 text-left text-sm text-[var(--muted)] underline underline-offset-4">
            Use a password instead
          </button>
          {state === "error" && (
            <p className="mt-3 text-sm text-[var(--danger)]">{message}</p>
          )}
        </>
      )}
    </main>
  );
}
