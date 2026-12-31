import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lets an open app notice that a newer version is live.
  env: { NEXT_PUBLIC_APP_VERSION: process.env.VERCEL_GIT_COMMIT_SHA ?? "" },
  images: {
    // Serve AVIF/WebP at the size each spot actually needs, instead of
    // shipping full-resolution JPGs to phones.
    formats: ["image/avif", "image/webp"],
    // Material photos are served from Supabase storage.
    remotePatterns: [{ protocol: "https", hostname: "*.supabase.co" }],
  },

  // Old SiteGround URLs go here once you have crawled the current site.
  // async redirects() {
  //   return [{ source: "/old-page", destination: "/estimate", permanent: true }];
  // },
};

export default nextConfig;
