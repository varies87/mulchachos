import { GOOGLE_REVIEWS_URL, type Testimonial } from "@/lib/content";

function Stars({ n }: { n: number }) {
  return (
    <span aria-label={`${n} out of 5`} className="text-[var(--clay)]">
      {"★".repeat(n)}
      <span className="text-[var(--line-strong)]">{"★".repeat(5 - n)}</span>
    </span>
  );
}

/**
 * Real customer quotes. Renders nothing until the owner adds some in the admin
 * panel — an empty testimonials rail is worse than none, and invented ones
 * would be dishonest.
 */
export default function Testimonials({ items }: { items: Testimonial[] }) {
  if (items.length === 0) return null;

  return (
    <section id="reviews" className="scroll-mt-20">
      <div className="mx-auto max-w-6xl px-6 py-20">
        <h2 className="text-3xl font-extrabold">What customers say</h2>

        <div className="mt-8 gap-6 sm:columns-2 lg:columns-3">
          {items.map((t, i) => (
            <figure key={t.id} className={"mb-6 break-inside-avoid rounded-xl border border-[var(--line)] bg-[var(--paper)] p-6 " + (i > 2 ? "hidden sm:block" : "")}>
              <Stars n={t.rating} />
              <blockquote className="mt-3 text-[var(--ink)]">
                “{t.quote}”
              </blockquote>
              <figcaption className="mt-4 text-sm text-[var(--muted)]">
                <span className="font-medium text-[var(--ink-soft)]">{t.author}</span>
                {t.neighborhood ? ` · ${t.neighborhood}` : ""}
              </figcaption>
            </figure>
          ))}
        </div>

        {GOOGLE_REVIEWS_URL && (
          <a
            href={GOOGLE_REVIEWS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 inline-block text-[var(--clay)] underline underline-offset-4"
          >
            See all our reviews on Google &rarr;
          </a>
        )}
      </div>
    </section>
  );
}
