import { after } from "next/server";
import webpush from "web-push";
import { tokenHash } from "@/lib/crew-notices";
import type { supabaseServer } from "@/lib/supabase-server";
import { timeLabel, todayDallas, wallParts } from "@/lib/tracker";

type Sb = Awaited<ReturnType<typeof supabaseServer>>;
interface Snap { status: string; at: string | null; type: string | null; note: string | null; material: string | null; where: string; crew: string[] }
export interface News { title: string; body: string }

/** The sending key, made once and kept where only an admin can read it. */
export async function pushKeys(sb: Sb): Promise<{ public_key: string; private_key: string } | null> {
  const read = async () => (await sb.from("crm_push_keys").select("public_key,private_key,send_hash").maybeSingle()).data;
  const hash = tokenHash();
  const have = await read();
  if (have) {
    // Lets the server send on its own, for the crew's taps and start-time reminders.
    if (hash && have.send_hash !== hash) await sb.from("crm_push_keys").update({ send_hash: hash }).eq("id", 1);
    return have;
  }
  const k = webpush.generateVAPIDKeys();
  // Reading again here would return the page's remembered "nothing yet", so use what the insert gives back.
  const { data } = await sb.from("crm_push_keys").upsert({ id: 1, public_key: k.publicKey, private_key: k.privateKey, send_hash: hash }, { ignoreDuplicates: true }).select("public_key,private_key").maybeSingle();
  return data;
}

async function snap(sb: Sb, id: string): Promise<Snap | null> {
  const { data } = await sb.from("crm_jobs").select("status,scheduled_at,appointment_type,crew_note,material,crm_customers(name,address),crm_job_crew(crew_id)").eq("id", id).maybeSingle();
  if (!data) return null;
  const c = data.crm_customers as unknown as { name: string; address: string | null } | null;
  return {
    status: data.status, at: data.scheduled_at, type: data.appointment_type, note: data.crew_note, material: data.material,
    where: c?.address ?? c?.name ?? "", crew: (data.crm_job_crew as { crew_id: string }[]).map((x) => x.crew_id),
  };
}

const booked = (s: Snap | null, today: string) => !!s && (s.status === "Scheduled" || (s.status === "Quoted" && s.type === "estimate")) && !!s.at && wallParts(s.at).date >= today;
export const whenShort = (at: string) =>
  `${new Date(wallParts(at).date + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" })} at ${timeLabel(at)}`;

/** What one worker should hear about a change, if anything. */
export function newsFor(id: string, was: Snap | null, now: Snap | null, today: string): News | null {
  const before = booked(was, today) && was!.crew.includes(id);
  const on = booked(now, today) && now!.crew.includes(id);
  // A material with a price typed into it stays out, same as on his page.
  const about = (s: Snap) => [s.where, s.material?.includes("$") ? null : s.material].filter(Boolean).join(" · ");
  const kind = (s: Snap) => (s.type === "estimate" ? "estimate" : "job");
  if (on && !before) return { title: `New ${kind(now!)}: ${whenShort(now!.at!)}`, body: about(now!) };
  if (on && kind(was!) !== kind(now!)) return { title: `Now ${kind(now!) === "job" ? "a job" : "an estimate"}: ${whenShort(now!.at!)}`, body: about(now!) };
  if (on && was!.at !== now!.at) return { title: `Time changed: ${whenShort(now!.at!)}`, body: about(now!) };
  if (on && now!.note && was!.note !== now!.note) return { title: `New note: ${whenShort(now!.at!)}`, body: now!.note.slice(0, 180) };
  // Booking the job leaves the estimate visit with whoever was sent, on its own row. He isn't off it.
  if (before && was!.type === "estimate" && now && now.type !== "estimate" && now.status === "Scheduled") return null;
  if (before && !on && now?.status !== "Completed") return { title: `You're off this ${kind(was!)}: ${whenShort(was!.at!)}`, body: was!.where };
  return null;
}

/** Make a change to a job, then notify whoever it affects. A failed notification never blocks the change. */
export async function tellCrew<T>(sb: Sb, jobId: string, change: () => PromiseLike<T>): Promise<T> {
  const was = await snap(sb, jobId).catch(() => null);
  const result = await change();
  try {
    const now = await snap(sb, jobId);
    const today = todayDallas();
    const news = [...new Set([...(was?.crew ?? []), ...(now?.crew ?? [])])].flatMap((id) => { const n = newsFor(id, was, now, today); return n ? [{ id, n }] : []; });
    if (news.length) {
      const [keys, { data: phones }] = await Promise.all([pushKeys(sb), sb.from("crm_crew_push").select("*,crm_crew!inner(active)").eq("crm_crew.active", true).in("crew_id", news.map((x) => x.id))]);
      if (keys && phones?.length) after(() => send(sb, keys, phones.map((p) => ({ ...p, news: news.find((x) => x.id === p.crew_id)!.n })), jobId));
    }
  } catch (e) { console.error("crew notification failed:", e); }
  return result;
}

async function send(sb: Sb, keys: { public_key: string; private_key: string }, phones: { id: string; endpoint: string; p256dh: string; auth: string; news: News }[], jobId: string) {
  await Promise.all(phones.map(async (p) => {
    try {
      await webpush.sendNotification({ endpoint: p.endpoint, keys: { p256dh: p.p256dh, auth: p.auth } }, JSON.stringify({ ...p.news, tag: jobId }), {
        vapidDetails: { subject: "https://www.prestonhollowmulchachos.com", publicKey: keys.public_key, privateKey: keys.private_key },
        TTL: 60 * 60 * 24 * 2, urgency: "high", timeout: 8000,
      });
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      // The phone turned them off or deleted the app, so stop counting it as on.
      if (code === 404 || code === 410) await sb.from("crm_crew_push").delete().eq("id", p.id);
      else console.error("crew notification failed:", code ?? (e as Error).message);
    }
  }));
}
