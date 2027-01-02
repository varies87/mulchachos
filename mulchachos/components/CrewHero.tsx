import Image from "next/image";
import CornerClip from "./CornerClip";

/**
 * The top of the home page and of the page ads point to. Ads show high
 * schoolers working, so the page opens with the same faces, a headline that
 * says what we do, our rating, and the form.
 */
export default function CrewHero({ children }: { children: React.ReactNode }) {
  return (
    <section className="bg-[var(--clay-deep)] text-white">
      <div className="mx-auto max-w-6xl lg:grid lg:grid-cols-[1.2fr_1fr] lg:items-center lg:gap-12 lg:px-6 lg:py-12">
        <div>
          <div className="relative">
            <Image
              src="/crew.jpg"
              alt="The Mulchachos crew in uniform with rakes, shovels, and a wheelbarrow"
              width={1080}
              height={1350}
              priority
              sizes="(max-width: 1024px) 100vw, 55vw"
              className="aspect-[2/1] w-full object-cover object-[50%_44%] lg:aspect-[4/3] lg:rounded-2xl"
            />
            <CornerClip />
          </div>
          <div className="px-6 pt-4 lg:px-0 lg:pt-7">
            <h1 className="max-w-[17ch] text-[min(2.2rem,8.8vw)] font-extrabold leading-[1.02] sm:text-6xl lg:text-[3.4rem]">
              Rock and mulch, spread by high schoolers.
            </h1>
            <p className="mt-3 max-w-md text-lg leading-snug text-white/90">
              We&apos;re the Mulchachos of Dallas. We deliver it and spread it in one visit.
            </p>
            <p className="mt-2 whitespace-nowrap text-[min(1rem,4.1vw)] font-medium">
              <span aria-hidden="true" className="tracking-wide">★★★★★</span>{" "}
              <a href="#reviews" className="underline underline-offset-4">on Google</a> · 350+ jobs · Insured
            </p>
          </div>
        </div>

        <div className="px-4 pb-8 pt-5 sm:px-6 lg:p-0">
          <div id="quote" className="scroll-mt-4 rounded-2xl bg-[var(--paper)] p-5 text-[var(--ink)] sm:p-7">
            <h2 className="mb-3 text-2xl font-extrabold">Get a free estimate.</h2>
            {children}
          </div>
        </div>
      </div>
    </section>
  );
}
