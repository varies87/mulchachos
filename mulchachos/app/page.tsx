import RequestEstimateForm from "@/components/RequestEstimateForm";
import SpringReminder from "@/components/SpringReminder";
import JobGallery from "@/components/JobGallery";
import CrewStory from "@/components/CrewStory";
import CrewHero from "@/components/CrewHero";
import StickyBar from "@/components/StickyBar";
import MulchachoPromise from "@/components/Promise";
import Testimonials from "@/components/Testimonials";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { getJobPhotos, getTestimonials } from "@/lib/content";
import type { Metadata } from "next";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

// Cached and refreshed every 5 minutes; admin saves refresh it immediately.
export const revalidate = 300;

// The home page form starts empty: no material or measurements yet.
const BLANK = {
  material_slug: "", material_name: "", square_feet: 0, depth_inches: 3, weed_fabric: false,
  limited_access: false, estimated_total: 0, quote_note: "", zip: "", beds: "",
};

export default async function Home() {
  const [photos, testimonials] = await Promise.all([getJobPhotos(), getTestimonials()]);

  return (
    <main>
      <SiteHeader />

      <CrewHero>
        <RequestEstimateForm quick summary={null} record={BLANK} />
      </CrewHero>

      <Testimonials items={testimonials} />

      <MulchachoPromise />

      <section id="work" className="mx-auto max-w-6xl px-6 pb-12 sm:pb-16">
        <h2 className="mb-5 text-3xl font-extrabold">On the job</h2>
        <JobGallery photos={photos} />
      </section>

      <CrewStory />

      <SpringReminder />

      <SiteFooter />
      <StickyBar />
    </main>
  );
}
