export const dynamic = "force-dynamic";

/** Which version is live, so an open app can tell that it is behind. */
export function GET() {
  return Response.json({ v: process.env.NEXT_PUBLIC_APP_VERSION ?? "" }, { headers: { "Cache-Control": "no-store" } });
}
