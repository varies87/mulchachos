import { GOOGLE_REVIEWS_URL, type Testimonial } from "@/lib/content";

export function Stars({ n }: { n: number }) {
  return (
    <span role="img" aria-label={`${n} out of 5 stars`} className="tracking-wide text-[var(--clay)]">
      {"★".repeat(n)}
      <span className="text-[var(--line-strong)]">{"★".repeat(5 - n)}</span>
    </span>
  );
}

/** A long review gets a double-wide card so the row stays even. */
const LONG = 350;

/**
 * Real customer reviews, right under the form. Shortest first, so
 * the rows line up. A swipe row on a phone, a grid on a computer. Renders
 * nothing until there are some. On a phone a long one trails off; Google has it all.
 */
export default function Testimonials({ items }: { items: Testimonial[] }) {
  if (items.length === 0) return null;
  // Reviews that mention the high schoolers go first: that is who the ads show.
  const crew = (t: Testimonial) => (/high school/i.test(t.quote) ? 0 : 1);
  const sorted = [...items].sort((a, b) => crew(a) - crew(b) || a.quote.length - b.quote.length);

  return (
    <section id="reviews" className="scroll-mt-6 bg-[var(--paper-warm)] py-12 sm:py-16">
      <div className="mx-auto flex max-w-6xl flex-wrap items-end justify-between gap-x-6 gap-y-2 px-6">
        <h2 className="text-3xl font-extrabold sm:text-4xl">What customers say</h2>
        {GOOGLE_REVIEWS_URL && (
          <a href={GOOGLE_REVIEWS_URL} target="_blank" rel="noopener noreferrer" className="font-medium text-[var(--clay)] underline underline-offset-4">
            Read them on Google
          </a>
        )}
      </div>
      <div className="mx-auto mt-7 flex max-w-6xl snap-x snap-mandatory scroll-px-6 gap-4 overflow-x-auto px-6 pb-3 [scrollbar-width:none] sm:grid sm:grid-cols-2 sm:gap-5 sm:overflow-visible sm:pb-0 lg:grid-cols-3">
        {sorted.map((t) => (
          <figure key={t.id} className={"flex w-[82%] shrink-0 snap-start flex-col rounded-xl bg-[var(--paper)] p-6 shadow-sm sm:w-auto " + (t.quote.length > LONG ? "lg:col-span-2" : "")}>
            <Stars n={t.rating} />
            <blockquote className="mt-3 line-clamp-[9] leading-relaxed sm:line-clamp-none">“{t.quote}”</blockquote>
            <figcaption className="mt-auto pt-4 text-sm text-[var(--muted)]">
              <span className="font-semibold text-[var(--ink)]">{t.author}</span>
              {t.neighborhood ? ` · ${t.neighborhood}` : ""}
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
