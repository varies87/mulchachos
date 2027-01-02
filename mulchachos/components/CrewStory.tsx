import Image from "next/image";

/** The crew, big, at the very top. Ads show high schoolers working, so the page opens with the same faces. */
export function CrewPhoto() {
  return (
    <Image
      src="/crew.jpg"
      alt="The Mulchachos crew in uniform with rakes, shovels, and a wheelbarrow"
      width={1080}
      height={1350}
      priority
      sizes="(max-width: 1024px) 100vw, 50vw"
      className="aspect-[5/3] w-full rounded-2xl object-cover object-[50%_48%] lg:aspect-[4/3]"
    />
  );
}

/** How it started, in a few lines. On the home page and on the page ads point to. */
export default function CrewStory() {
  return (
    <section className="mx-auto max-w-6xl px-6 py-12 sm:py-16">
      <h2 className="text-3xl font-extrabold">Started with a wagon.</h2>
      <p className="mt-4 max-w-2xl text-lg leading-relaxed text-[var(--ink-soft)]">
        Harrison started the Mulchachos his freshman year of high school,
        inspired by the Boy Scouts&apos; mulch sales. Four years and hundreds
        of jobs later, we&apos;re still at it. We&apos;re insured, and if
        something isn&apos;t right when we leave, call and we&apos;ll come back.
      </p>
      <a href="/about" className="mt-4 inline-block font-medium text-[var(--clay)] underline underline-offset-4">Our story</a>
    </section>
  );
}
