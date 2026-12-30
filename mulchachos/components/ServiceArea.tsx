import { SERVICE_CITIES } from "@/lib/content";
import { PHONE } from "./SiteHeader";

/**
 * Where we deliver: the DFW cities a visitor is likely to live in. Cold ad
 * traffic needs to see their own city here and think "yes, they come to me."
 */
export default function ServiceArea() {
  return (
    <section className="mx-auto max-w-6xl px-6 pb-14 sm:pb-20">
      <h2 className="text-3xl font-extrabold sm:text-4xl">Where we work</h2>
      <ul className="mt-5 flex flex-wrap gap-2">
        {SERVICE_CITIES.map((city) => (
          <li key={city} className="rounded-full bg-[var(--paper-deep)] px-4 py-2 font-medium">{city}</li>
        ))}
      </ul>
      <p className="mt-5 text-[var(--ink-soft)]">
        Not sure if we come to you?{" "}
        <a href={"tel:" + PHONE} className="whitespace-nowrap font-medium text-[var(--clay)] underline underline-offset-4">Call {PHONE}</a>
      </p>
    </section>
  );
}
