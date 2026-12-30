import { createHash, createHmac } from "crypto";
import webpush from "web-push";
import { supabasePublic } from "@/lib/supabase-public";

// Notifications that no signed-in admin triggered: a crew member tapped
// something, or a job just started. The database only hands over what to send to
// someone holding our token, which is derived from a secret only the server has.

const token = () => (process.env.RESEND_API_KEY ? createHmac("sha256", process.env.RESEND_API_KEY).update("crew-notices").digest("hex") : null);
/** What the database keeps, so it can recognize the token without knowing it. */
export const tokenHash = () => { const t = token(); return t ? createHash("sha256").update(t).digest("hex") : null; };

interface Batch { public_key?: string; private_key?: string; send: { id: string; endpoint: string; p256dh: string; auth: string; title: string; body: string; tag: string | null; path: string | null }[] }

/** Send everything that is waiting, including reminders that just came due. Safe to call at any time. */
export async function flushNotices(): Promise<number> {
  const t = token();
  if (!t) return 0;
  const sb = supabasePublic();
  const { data, error } = await sb.rpc("crew_notices_claim", { p_token: t });
  if (error) { console.error("crew notices failed:", error.message); return 0; }
  const batch = data as Batch | null;
  if (!batch?.send.length || !batch.public_key || !batch.private_key) return 0;
  const vapidDetails = { subject: "https://www.prestonhollowmulchachos.com", publicKey: batch.public_key, privateKey: batch.private_key };
  const gone: string[] = [];
  await Promise.all(batch.send.map(async (n) => {
    try {
      await webpush.sendNotification({ endpoint: n.endpoint, keys: { p256dh: n.p256dh, auth: n.auth } },
        JSON.stringify({ title: n.title, body: n.body, tag: n.tag ?? undefined, path: n.path ?? undefined }),
        { vapidDetails, TTL: 60 * 60 * 12, urgency: "high", timeout: 8000 });
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) gone.push(n.id);
      else console.error("crew notice failed:", code ?? (e as Error).message);
    }
  }));
  if (gone.length) await sb.rpc("crew_push_gone", { p_token: t, p_ids: gone });
  return batch.send.length - gone.length;
}
