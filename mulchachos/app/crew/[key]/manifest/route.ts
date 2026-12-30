/** Lets a phone save this worker's own link as an app. */
export async function GET(_: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  if (!/^[0-9a-f]{32}$/.test(key)) return new Response("Not found", { status: 404 });
  return Response.json(
    {
      id: `/crew/${key}`, name: "Mulchachos Jobs", short_name: "Mulchachos",
      start_url: `/crew/${key}`, scope: `/crew/${key}`, display: "standalone",
      background_color: "#0E0F10", theme_color: "#131516",
      icons: [
        { src: "/icon.png", sizes: "512x512", type: "image/png" },
        { src: "/apple-icon.png", sizes: "180x180", type: "image/png" },
      ],
    },
    { headers: { "Content-Type": "application/manifest+json", "Cache-Control": "private, no-store" } }
  );
}
