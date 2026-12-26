"use client";

import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase-browser";

const input =
  "w-full rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3 py-2.5 text-sm focus:border-[var(--clay)] focus:outline-none";

export default function PasswordPage() {
  const [pw, setPw] = useState("");
  const [again, setAgain] = useState("");
  const [msg, setMsg] = useState("");
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);

  async function save() {
    setMsg("");
    if (pw.length < 10) return setMsg("Use at least 10 characters.");
    if (pw !== again) return setMsg("Those don't match.");
    setBusy(true);
    const { error } = await supabaseBrowser().auth.updateUser({ password: pw });
    setBusy(false);
    if (error) setMsg(error.message);
    else {
      setOk(true);
      setPw("");
      setAgain("");
    }
  }

  return (
    <main className="mx-auto max-w-sm px-5 py-8">
      <h1 className="font-[family-name:var(--font-display)] text-3xl font-extrabold tracking-tight">Set a password</h1>
      <p className="mt-2 text-sm text-[var(--muted)]">
        Then you can sign in on your Home Screen app with it. Let your phone save it, and Face ID will fill it in.
      </p>
      <input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="New password" className={input + " mt-5"} />
      <input type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} placeholder="Type it again" className={input + " mt-3"} />
      <button onClick={save} disabled={busy} className="mt-3 rounded-lg bg-[var(--clay)] px-5 py-3 font-medium text-white disabled:opacity-60">
        {busy ? "Saving…" : "Save password"}
      </button>
      {msg && <p className="mt-3 text-sm text-[var(--danger)]">{msg}</p>}
      {ok && <p className="mt-3 text-sm text-[var(--success)]">Saved. You can sign in with it from now on.</p>}
    </main>
  );
}
