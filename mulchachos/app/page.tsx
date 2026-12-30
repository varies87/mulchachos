import Image from "next/image";
import RequestEstimateForm from "@/components/RequestEstimateForm";
import SpringReminder from "@/components/SpringReminder";
import TextUs from "@/components/TextUs";
import JobGallery from "@/components/JobGallery";
import Testimonials, { Stars } from "@/components/Testimonials";
import ServiceArea from "@/components/ServiceArea";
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

const OUTLINE =
  "inline-block rounded-full border-2 border-[var(--clay)] px-7 py-[14px] " +
  "text-lg font-medium text-[var(--clay)] hover:bg-[var(--clay)] hover:text-white";

const STEPS = [
  { title: "Send photos or measure", body: "Snap a few photos of your beds, or measure them online. Either works." },
  { title: "We text to confirm", body: "We go over the material and the amount and reach out to confirm and schedule." },
  { title: "Delivered and spread in one visit", body: "We dump it where it is easiest to work from and spread it the same day. Nothing sits in your driveway." },
];

export default async function Home() {
  const [photos, testimonials] = await Promise.all([getJobPhotos(), getTestimonials()]);
  // One short review sits at the very top. The rest come right after.
  const top = testimonials.find((t) => t.rating === 5 && t.quote.length <= 130) ?? null;

  return (
    <main>
      <SiteHeader />

      <section className="mx-auto grid max-w-6xl gap-9 px-6 pb-12 pt-8 sm:pb-16 sm:pt-14 lg:grid-cols-[1.15fr_1fr] lg:items-center lg:gap-14">
        <div>
          <h1 className="text-[min(2.6rem,10.6vw)] font-extrabold leading-[1.02] sm:text-6xl lg:text-[3.25rem] xl:text-[3.35rem]">
            Rock and mulch,<br /><span className="text-[var(--clay)]">delivered and spread.</span>
          </h1>
          <p className="mt-5 max-w-md text-lg text-[var(--ink-soft)]">Send a few photos and we&apos;ll take it from there.</p>
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
            <TextUs className={OUTLINE}>Text us photos</TextUs>
            <a href="/estimate" className="font-medium text-[var(--clay)] underline underline-offset-4">
              or measure it yourself
            </a>
          </div>
          {!top && <p className="mt-6 text-[var(--ink-soft)]">Insured, and based in Dallas.</p>}
          {top && (
            <figure className="mt-8 max-w-md">
              <Stars n={5} />
              <blockquote className="mt-1.5 text-lg leading-snug">“{top.quote}”</blockquote>
              <figcaption className="mt-2 text-sm text-[var(--ink-soft)]">
                <span className="font-semibold text-[var(--ink)]">{top.author}</span> · <a href="#reviews" className="underline underline-offset-4">Rated 5 stars on Google</a> · Insured
              </figcaption>
            </figure>
          )}
        </div>

        <div id="quote" className="scroll-mt-6 rounded-2xl border border-[var(--line)] p-5 shadow-lg shadow-[#453738]/5 sm:p-7">
          <h2 className="text-2xl font-extrabold">Get a free price.</h2>
          <p className="mb-5 mt-1 text-[var(--ink-soft)]">We&apos;ll text you back. Nothing is booked.</p>
          <RequestEstimateForm quick summary={null} record={BLANK} />
        </div>
      </section>

      <Testimonials items={testimonials.filter((t) => t !== top)} />

      <section className="mx-auto grid max-w-6xl items-center gap-7 px-6 py-14 sm:py-20 md:grid-cols-[1.1fr_1fr] md:gap-14">
        <Image
          src="/crew.jpg"
          alt="The Preston Hollow Mulchachos crew in uniform with rakes, shovels, and a wheelbarrow"
          width={1080}
          height={1350}
          sizes="(max-width: 768px) 100vw, 50vw"
          className="aspect-[4/4.2] w-full rounded-2xl object-cover object-[50%_75%]"
        />
        <div>
          <h2 className="text-3xl font-extrabold sm:text-5xl">Started with a wagon.</h2>
          <p className="mt-4 text-lg leading-relaxed text-[var(--ink-soft)]">
            Harrison started Mulchachos his freshman year of high school,
            inspired by the Boy Scouts&apos; mulch sales. Four years and
            hundreds of jobs later, we continue to offer quality mulch and
            rock installs across Dallas. We&apos;re insured, and if something is not right when we
            leave, call and we come back.
          </p>
          <a href="/about" className="mt-5 inline-block font-medium text-[var(--clay)] underline underline-offset-4">Our story</a>
        </div>
      </section>

      <section className="bg-[var(--ink)] text-white">
        <div className="mx-auto max-w-6xl px-6 py-12 sm:py-16">
          <h2 className="text-3xl font-extrabold sm:text-4xl">How it works</h2>
          <ol className="mt-7 grid gap-7 sm:mt-9 sm:grid-cols-3 sm:gap-10">
            {STEPS.map((s, i) => (
              <li key={s.title} className="flex gap-4 sm:block">
                <span aria-hidden="true" className="w-9 shrink-0 font-[family-name:var(--font-display)] text-5xl font-extrabold leading-none text-[var(--rose)]">{i + 1}</span>
                <div>
                  <h3 className="text-xl font-semibold sm:mt-4">{s.title}</h3>
                  <p className="mt-1.5 text-white/80">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="work" className="mx-auto max-w-6xl px-6 py-14 sm:py-20">
        <h2 className="text-3xl font-extrabold sm:text-4xl">Recent jobs</h2>
        <p className="mb-6 mt-2 max-w-xl text-[var(--ink-soft)]">A few loads from around Dallas this season.</p>
        <JobGallery photos={photos} />
      </section>

      <ServiceArea />

      <SpringReminder />

      <section className="bg-[var(--clay)] text-white">
        <div className="mx-auto flex max-w-6xl flex-col items-start gap-6 px-6 py-12 sm:flex-row sm:items-center sm:justify-between sm:py-16">
          <div>
            <h2 className="text-4xl font-extrabold">Ready for fresh beds?</h2>
          </div>
          <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:gap-5">
            <a href="#quote" className="inline-block rounded-full bg-white px-7 py-4 text-center text-lg font-medium text-[var(--clay)] hover:bg-white/90">
              Get a free estimate
            </a>
            <a href="/estimate" className="font-medium text-white underline underline-offset-4">
              or measure it yourself
            </a>
            <a href="tel:214-708-7503" className="font-medium text-white underline underline-offset-4">
              or call 214-708-7503
            </a>
          </div>
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}
