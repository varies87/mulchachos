import { notifyOwner } from "@/lib/notify";
import { supabasePublic } from "@/lib/supabase-public";

export const dynamic = "force-dynamic";

/**
 * Runs every hour (vercel.json). If a request has sat unanswered for two hours,
 * email a reminder, during the day in Dallas only. The database function stamps
 * what it returns, so calling this more often never sends more email.
 */
export async function GET() {
  const hour = Number(new Date().toLocaleString("en-US", { hour: "numeric", hourCycle: "h23", timeZone: "America/Chicago" }));
  if (hour < 8 || hour >= 21) return Response.json({ ok: true });

  const { data, error } = await supabasePublic().rpc("claim_request_nudge");
  if (error) {
    console.error("nudge failed:", error.message);
    return Response.json({ ok: false }, { status: 500 });
  }
  const n = (data as { waiting: number; oldest_hours: number }[] | null)?.[0];
  if (n && n.waiting > 0) {
    const who = n.waiting === 1 ? "1 request is" : `${n.waiting} requests are`;
    const age = n.oldest_hours >= 48 ? `${Math.round(n.oldest_hours / 24)} days` : `${n.oldest_hours} hours`;
    await notifyOwner({
      subject: `Still waiting: ${who} unanswered`,
      html: `<div style="font-family:Arial,Helvetica,sans-serif;color:#453738;font-size:16px;line-height:1.5;">
        <p>${who} still marked new. The oldest came in ${age} ago.</p>
        <p><a href="https://www.prestonhollowmulchachos.com/admin/requests" style="color:#B7655D;">Open requests &rarr;</a></p>
        <p style="color:#8A7878;font-size:13px;">Change the status once you've replied and these stop.</p></div>`,
    });
  }
  return Response.json({ ok: true });
}
