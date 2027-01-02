import OneScreen from "./OneScreen";
import SiteHeader from "./SiteHeader";
import SiteFooter from "./SiteFooter";
import { BAGS_PER_YARD } from "@/lib/pricing";
import type { Material, PricingSettings } from "@/lib/materials";
import { GOOGLE_REVIEWS_URL, type Testimonial } from "@/lib/content";

/**
 * The whole public pitch: who we are, what it costs, and one card to order.
 * The home page opens it on mulch; the page rock ads point to opens it on rock.
 *
 * Bag sizes are the amounts Harrison set (Jan 2027): jobs big enough to be
 * worth the trip. Past mulch jobs ran smaller (20, 32 and 56 bags at the low,
 * middle and high end), so these nudge people up.
 */
const SIZES: [number, number, number] = [40, 60, 80];

/** "ASAP" plus the next three months, on Dallas time. */
function months(): string[] {
  const now = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Chicago" }));
  const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return ["ASAP", ...[1, 2, 3].map((i) => names[(now.getMonth() + i) % 12])];
}

/** A long review is cut to its best sentence: the one about the crew if there is one, else the first. */
function short(quote: string): string {
  if (quote.length <= 170) return quote;
  const sentences = quote.match(/[^.!?]+[.!?]+/g)?.map((x) => x.trim()) ?? [quote];
  return sentences.find((x) => /high school/i.test(x)) ?? sentences[0];
}

export default function Fresh({
  start,
  materials,
  settings,
  testimonials,
}: {
  start: "mulch" | "rock";
  materials: Material[];
  settings: PricingSettings;
  testimonials: Testimonial[];
}) {
  const mulch = materials.find((m) => m.category === "mulch") ?? null;
  const bagPrice = mulch ? Math.round((mulch.cost_per_yard / BAGS_PER_YARD) * 100) / 100 : 0;
  const minBags = Math.max(1, Math.round(settings.mulch_min_yards * BAGS_PER_YARD));
  const sizes = SIZES.map((n) => Math.max(n, minBags)) as [number, number, number];
  const price = "$" + (Number.isInteger(bagPrice) ? bagPrice : bagPrice.toFixed(2));
  // Short reviews read in a glance; ones that mention the crew's age go first.
  const quotes = [...testimonials]
    .filter((t) => t.rating === 5)
    .sort((a, b) => Number(/high school/i.test(b.quote)) - Number(/high school/i.test(a.quote)) || a.quote.length - b.quote.length)
    .slice(0, 3);

  return (
    <main>
      <SiteHeader />

      <section className="mx-auto grid max-w-5xl gap-6 px-4 pb-12 pt-4 sm:px-6 sm:pt-8 lg:grid-cols-2 lg:items-start lg:gap-12 lg:pt-12">
        <div>
          {/* Cut to size ahead of time: the phone gets a small strip instead of the whole portrait. */}
          <picture>
            <source media="(min-width: 1024px)" srcSet="/crew-wide.webp" width={880} height={660} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/crew-strip.webp"
              alt="The Mulchachos crew in uniform with rakes, shovels, and a wheelbarrow"
              width={660}
              height={264}
              fetchPriority="high"
              decoding="async"
              className="w-full rounded-2xl bg-[var(--paper-deep)]"
            />
          </picture>
          <h1 className="mt-4 text-[min(2.5rem,10.2vw)] font-extrabold leading-[1.02] sm:text-6xl lg:text-[3.4rem]">
            {mulch && start === "mulch" ? (
              <>Mulch, spread for <span className="whitespace-nowrap text-[var(--clay-deep)]">{price} a bag.</span></>
            ) : (
              <>Rock, delivered and spread.</>
            )}
          </h1>
          <p className="mt-2 text-lg text-[var(--ink-soft)]">
            By the Mulchachos, a crew of Dallas high schoolers.{" "}
            <a href="#reviews" className="whitespace-nowrap font-medium text-[var(--ink)]"><span aria-hidden="true" className="text-[var(--clay)]">★★★★★</span> on Google</a>
          </p>
        </div>

        {mulch ? (
          <OneScreen start={start} bagPrice={bagPrice} minBags={minBags} sizes={sizes} mulchSlug={mulch.slug} mulchName={mulch.name} months={months()} />
        ) : null}
      </section>

      {quotes.length > 0 && (
        <section id="reviews" className="scroll-mt-4 bg-[var(--paper-warm)]">
          <div className="mx-auto max-w-5xl px-6 py-10">
            <ul className="grid gap-6 md:grid-cols-3">
              {quotes.map((t) => (
                <li key={t.id}>
                  <span aria-label="5 out of 5 stars" role="img" className="text-[var(--clay)]">★★★★★</span>
                  <p className="mt-1 leading-relaxed">“{short(t.quote)}”</p>
                  <p className="mt-1 text-sm text-[var(--muted)]">{t.author}, on Google</p>
                </li>
              ))}
            </ul>
            <p className="mt-6 text-[var(--ink-soft)]">
              350+ jobs done. Insured. If it&apos;s not right, we come back.{" "}
              {GOOGLE_REVIEWS_URL && <a href={GOOGLE_REVIEWS_URL} target="_blank" rel="noopener noreferrer" className="font-medium text-[var(--clay-deep)] underline underline-offset-4">Read our reviews</a>}
            </p>
          </div>
        </section>
      )}

      <SiteFooter />
    </main>
  );
}
