import Fresh from "@/components/Fresh";
import { getActiveMaterials, getPricingSettings } from "@/lib/materials";
import { getTestimonials } from "@/lib/content";
import type { Metadata } from "next";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

// Built ahead of time and refreshed every 5 minutes, so it loads instantly and
// a price change in the admin shows up without a deploy.
export const revalidate = 300;

export default async function Home() {
  const [materials, settings, testimonials] = await Promise.all([getActiveMaterials(), getPricingSettings(), getTestimonials()]);
  return <Fresh start="mulch" materials={materials} settings={settings} testimonials={testimonials} />;
}
