import Image from "next/image";

/** Who shows up. On the home page and on the page ads point to. */
export default function CrewStory() {
  return (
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
  );
}
