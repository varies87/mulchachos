import { flushNotices } from "@/lib/crew-notices";

export const dynamic = "force-dynamic";

/** Runs every five minutes (vercel.json): reminds the crew to clock in when a job starts, and sends anything still waiting. */
export async function GET() {
  await flushNotices();
  return Response.json({ ok: true });
}
