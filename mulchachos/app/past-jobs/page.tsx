import type { Metadata } from "next";
import Image from "next/image";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import JobClips from "@/components/JobClips";
import { getJobPhotos } from "@/lib/content";

export const metadata: Metadata = {
  title: "Past jobs",
  description: "Rock and mulch jobs the Mulchachos have done around Dallas.",
  alternates: { canonical: "/past-jobs" },
};

// Photos added in the admin show up here within 5 minutes.
export const revalidate = 300;

/**
 * Proof, kept off the home page so the home page stays light. Nothing here
 * loads until someone taps "See our past jobs".
 */
export default async function PastJobs() {
  const photos = await getJobPhotos();

  return (
    <main>
      <SiteHeader />
      <section className="mx-auto max-w-5xl px-4 pb-14 pt-6 sm:px-6 sm:pt-10">
        <h1 className="text-4xl font-extrabold sm:text-5xl">Past jobs</h1>
        <p className="mt-2 text-lg text-[var(--ink-soft)]">Rock and mulch we&apos;ve spread around Dallas.</p>

        {photos.length > 0 && (
          <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {photos.map((p) => (
              <li key={p.id}>
                <div className="relative aspect-square overflow-hidden rounded-xl bg-[var(--paper-deep)]">
                  <Image src={p.image_url} alt={p.caption ?? "A finished Mulchachos job"} fill sizes="(max-width: 640px) 50vw, 25vw" className="object-cover" />
                </div>
                {(p.caption || p.neighborhood) && <p className="mt-1.5 text-sm text-[var(--ink-soft)]">{[p.caption, p.neighborhood].filter(Boolean).join(" · ")}</p>}
              </li>
            ))}
          </ul>
        )}

        <div className="mt-6">
          <JobClips />
        </div>

        <a href="/" className="mt-10 inline-block rounded-full bg-[var(--clay-deep)] px-7 py-4 text-lg font-semibold text-white">Get a price for yours</a>
      </section>
      <SiteFooter />
    </main>
  );
}
