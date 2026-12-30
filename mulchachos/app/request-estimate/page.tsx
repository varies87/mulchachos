import type { Metadata } from "next";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import CrewStory from "@/components/CrewStory";
import Testimonials, { TopReview, pickTop } from "@/components/Testimonials";
import { getTestimonials } from "@/lib/content";
import RequestEstimateForm from "@/components/RequestEstimateForm";
import {
  getActiveMaterials,
  getDiscountTiers,
  getFabricTiers,
  getPricingSettings,
} from "@/lib/materials";
import { buildQuote, money, showsPrice } from "@/lib/pricing";
import { decodeQuote } from "@/lib/quote-link";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Get a free estimate",
  description:
    "Send your beds, a few photos, and the times that work. No payment and " +
    "nothing booked — we call or text to confirm the material and volume first.",
};

const MONO = "font-[family-name:var(--font-mono)]";

export default async function RequestEstimatePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const [params, materials, settings, tiers, fabricTiers, testimonials] = await Promise.all([
    searchParams,
    getActiveMaterials(),
    getPricingSettings(),
    getDiscountTiers(),
    getFabricTiers(),
    getTestimonials(),
  ]);
  const top = pickTop(testimonials);

  const state = decodeQuote(params);
  const material =
    materials.find((m) => m.slug === state.material) ?? materials[0] ?? null;

  const squareFeet = state.beds.reduce((sum, b) => sum + b.length * b.width, 0);

  const quote =
    material && squareFeet > 0
      ? buildQuote({
          material,
          settings,
          tiers,
          fabricTiers,
          weedFabric: state.fabric,
          squareFeet,
          depthInches: state.depth,
          zip: state.zip,
          limitedAccess: state.access,
        })
      : null;

  const hasQuote = !!(material && quote && squareFeet > 0);
  // No measurements and no on-site visit: the photo-first free estimate,
  // which is where ads point.
  const photoFirst = !hasQuote && params.visit !== "1";
  // Rock prices are texted, not shown, so they stay out of the page
  // entirely (hidden fields included). The server rebuilds the real total.
  const priced = hasQuote && showsPrice(material!.category);

  const summary = hasQuote
    ? {
        materialName: material!.name,
        category: material!.category,
        yards: quote!.billedYards,
        // Never includes weed fabric, which is priced per job.
        total: priced ? quote!.shownTotal : null,
        fabric: state.fabric,
        note:
          `${quote!.billedYards.toFixed(2)} yd³ of ${material!.name}` +
          (priced ? `, about ${money(quote!.shownTotal)}` : ", price to be texted") +
          (state.fabric ? ", plus weed fabric (price to be texted)" : ""),
      }
    : null;

  // Ads land here, from people who have never heard of us: a short form, then
  // the same proof as the home page.
  if (photoFirst) {
    return (
      <main>
        <SiteHeader />
        <section className="mx-auto grid max-w-6xl gap-8 px-6 pb-12 pt-8 sm:pb-16 sm:pt-14 lg:grid-cols-[1fr_1.05fr] lg:items-center lg:gap-14">
          <div>
            <h1 className="text-[min(2.6rem,10.6vw)] font-extrabold leading-[1.02] sm:text-6xl">Get a free estimate.</h1>
            <p className="mt-4 max-w-md text-lg text-[var(--ink-soft)]">Rock and mulch, delivered and spread across Dallas. No commitment.</p>
            {top && <TopReview t={top} />}
          </div>
          <div className="rounded-2xl border border-[var(--line)] p-5 shadow-lg shadow-[#453738]/5 sm:p-7">
            <RequestEstimateForm
              quick
              summary={null}
              record={{ material_slug: "", material_name: "", square_feet: 0, depth_inches: state.depth, weed_fabric: false, limited_access: false, estimated_total: 0, quote_note: "", zip: state.zip, beds: "" }}
            />
          </div>
        </section>
        <Testimonials items={testimonials.filter((t) => t !== top)} />
        <CrewStory />
        <SiteFooter />
      </main>
    );
  }

  return (
    <main>
      <SiteHeader />

      <section className="mx-auto max-w-3xl px-6 pb-4 pt-12">
        <p className={MONO + " text-xs uppercase tracking-widest text-[var(--clay)]"}>
          No commitment
        </p>
        <h1 className="mt-3 max-w-2xl text-4xl font-extrabold sm:text-5xl">
          Send your request.
        </h1>
        <p className="mt-5 max-w-xl text-lg text-[var(--ink-soft)]">
          {params.visit === "1"
            ? "A Mulchacho will come out for a free estimate. No commitment."
            : hasQuote
            ? "Your estimate is attached below. Send it over with a couple of photos and we'll call or text to confirm the material and volume. Nothing is booked or charged."
            : "No commitment."}
        </p>
      </section>

      <div className="mx-auto max-w-3xl px-6 pb-24 pt-6">
        <RequestEstimateForm
          summary={summary}
          defaultVisit={params.visit === "1"}
          record={{
            material_slug: hasQuote ? material!.slug : "",
            material_name: hasQuote ? material!.name : "",
            square_feet: squareFeet || 0,
            depth_inches: state.depth,
            weed_fabric: state.fabric,
            limited_access: state.access,
            estimated_total: priced ? quote!.shownTotal : 0,
            quote_note: summary?.note ?? "",
            zip: state.zip,
            beds: state.beds.map((b) => `${b.length}x${b.width}`).join("_"),
          }}
        />
      </div>

      <SiteFooter />
    </main>
  );
}
