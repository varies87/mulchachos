import type { Metadata } from "next";
import Image from "next/image";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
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
  const [params, materials, settings, tiers, fabricTiers] = await Promise.all([
    searchParams,
    getActiveMaterials(),
    getPricingSettings(),
    getDiscountTiers(),
    getFabricTiers(),
  ]);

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

  return (
    <main>
      <SiteHeader />

      <section className="mx-auto max-w-3xl px-6 pb-4 pt-12">
        <p className={MONO + " text-xs uppercase tracking-widest text-[var(--clay)]"}>
          {photoFirst ? "Free estimate" : "No commitment"}
        </p>
        <h1 className="mt-3 max-w-2xl text-4xl font-extrabold sm:text-5xl">
          {photoFirst ? "Get a free estimate." : "Send your request."}
        </h1>
        <p className="mt-5 max-w-xl text-lg text-[var(--ink-soft)]">
          {params.visit === "1"
            ? "Tell us where the beds are and a Mulchacho will come measure, free. We'll text to set a time, and nothing is booked or charged until you say go."
            : hasQuote
            ? "Your estimate is attached below. Send it over with a couple of photos and we'll call or text to confirm the material and volume. Nothing is booked or charged."
            : "Send a few photos of your beds and your address. We'll figure out the material and amount and call or text you with an estimate. Nothing is booked or charged until you say go."}
        </p>

        {photoFirst && (
          <ol className="mt-6 grid grid-cols-3 gap-3 text-sm sm:text-base">
            {[
              ["1", "Add photos"],
              ["2", "Your address"],
              ["3", "We call or text a price"],
            ].map(([n, t]) => (
              <li key={n} className="flex items-start gap-2">
                <span className={MONO + " mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--clay)] text-[11px] text-white"}>{n}</span>
                <span className="font-medium leading-snug">{t}</span>
              </li>
            ))}
          </ol>
        )}

        {photoFirst && (
          <div className="mt-8 flex items-center gap-4 rounded-lg border border-[var(--line)] p-3">
            <Image
              src="/crew.jpg"
              alt="The Preston Hollow Mulchachos crew"
              width={96}
              height={120}
              className="h-[96px] w-[77px] shrink-0 rounded-md object-cover"
            />
            <p className="text-sm text-[var(--ink-soft)]">
              <span className="block font-medium text-[var(--ink)]">Locally owned in Dallas.</span>
              Started with a wagon. Four years and hundreds of jobs later,
              it&apos;s a real crew.
            </p>
          </div>
        )}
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
