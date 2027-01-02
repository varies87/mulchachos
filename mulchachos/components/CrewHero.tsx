import Image from "next/image";
import CornerClip from "./CornerClip";

/**
 * The top of the home page and of the page ads point to. Ads show high
 * schoolers working, so the page opens with the same faces, one line people
 * remember, and the form.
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
              className="aspect-[3/2] w-full object-cover object-[50%_48%] sm:aspect-[2/1] lg:aspect-[4/3] lg:rounded-2xl"
            />
            <CornerClip />
          </div>
          <div className="px-6 pt-5 lg:px-0 lg:pt-7">
            <h1 className="text-[min(3.1rem,12.4vw)] font-extrabold leading-[0.95] sm:text-7xl lg:text-[4.1rem]">
              You point.<br />We shovel.
            </h1>
            <p className="mt-3 max-w-md text-lg leading-snug text-white/90">
              We&apos;re the Mulchachos, Dallas high schoolers who deliver and spread rock and mulch.
            </p>
          </div>
        </div>

        <div className="px-4 pb-8 pt-6 sm:px-6 lg:p-0">
          <div id="quote" className="scroll-mt-4 rounded-2xl bg-[var(--paper)] p-5 text-[var(--ink)] sm:p-7">
            <h2 className="text-2xl font-extrabold">Want a price?</h2>
            <p className="mb-5 mt-1 text-[var(--ink-soft)]">Leave your number and we&apos;ll text you. Photos help.</p>
            {children}
          </div>
        </div>
      </div>
    </section>
  );
}
