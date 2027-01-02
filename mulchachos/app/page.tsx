import RequestEstimateForm from "@/components/RequestEstimateForm";
import SpringReminder from "@/components/SpringReminder";
import JobGallery from "@/components/JobGallery";
import CrewStory, { CrewPhoto } from "@/components/CrewStory";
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

      <section className="mx-auto grid max-w-6xl gap-7 px-6 pb-12 pt-5 sm:pb-16 sm:pt-10 lg:grid-cols-[1.15fr_1fr] lg:items-center lg:gap-14">
        <div>
          <CrewPhoto />
          <h1 className="mt-5 text-[min(2rem,7.7vw)] font-extrabold leading-tight sm:text-5xl">We&apos;re the Mulchachos.</h1>
          <p className="mt-2 max-w-md text-lg text-[var(--ink-soft)]">Dallas high schoolers who deliver and spread rock and mulch.</p>
        </div>

        <div id="quote" className="scroll-mt-6 rounded-2xl border border-[var(--line)] p-5 sm:p-7">
          <h2 className="text-2xl font-extrabold">Want a price?</h2>
          <p className="mb-5 mt-1 text-[var(--ink-soft)]">Leave your number and we&apos;ll text you. Photos help.</p>
          <RequestEstimateForm quick summary={null} record={BLANK} />
        </div>
      </section>

      <Testimonials items={testimonials} />

      <CrewStory />

      <section id="work" className="mx-auto max-w-6xl px-6 pb-14 sm:pb-20">
        <h2 className="mb-5 text-3xl font-extrabold">Recent jobs</h2>
        <JobGallery photos={photos} />
      </section>

      <SpringReminder />

      <SiteFooter />
    </main>
  );
}
