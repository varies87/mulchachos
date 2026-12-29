import { BILLING, rockRange, unitPrice } from "@/lib/pricing";
import type { Metadata } from "next";
import Image from "next/image";
import SiteHeader from "@/components/SiteHeader";
import WeedFabric from "@/components/WeedFabric";
import SiteFooter from "@/components/SiteFooter";
import { getActiveMaterials, getPricingSettings } from "@/lib/materials";

// Cached and refreshed every 5 minutes; admin saves refresh it immediately.
export const revalidate = 300;

export const metadata: Metadata = {
  title: "Materials",
  description:
    "Mulch, decomposed granite, and river rock we deliver and " +
    "spread across Dallas and nearby cities.",
  alternates: { canonical: "/materials" },
};

const MONO = "font-[family-name:var(--font-mono)]";

const BTN =
  "inline-block rounded-full border border-[var(--clay)] " +
  "px-4 py-2 text-sm font-medium text-[var(--clay)] " +
  "hover:bg-[var(--clay)] hover:text-white";

export default async function MaterialsPage() {
  const [materials, settings] = await Promise.all([getActiveMaterials(), getPricingSettings()]);

  const mulch = materials.filter((m) => m.category === "mulch");
  const rock = materials.filter((m) => m.category !== "mulch");

  return (
    <main>
      <SiteHeader />

      <section className="mx-auto max-w-6xl px-6 pb-4 pt-12">
        <h1 className="max-w-2xl text-4xl font-extrabold sm:text-6xl">
          What goes in the beds.
        </h1>
        <p className="mt-5 max-w-xl text-lg text-[var(--ink-soft)]">
          Mulch is priced by the bag and rock is priced per job, both
          delivered and spread. {BILLING.both}
        </p>
      </section>

      <Group title="Rock and granite" items={rock} note={rockRange(settings.minimum_job)} />
      <Group title="Mulch" items={mulch} />

      <WeedFabric />

      <SiteFooter />
    </main>
  );
}

type Item = Awaited<ReturnType<typeof getActiveMaterials>>[number];

function Group({ title, items, note }: { title: string; items: Item[]; note?: string }) {
  if (items.length === 0) return null;

  return (
    <section className="mx-auto max-w-6xl px-6 py-12">
      <h2 className={ MONO + " text-xs uppercase tracking-widest text-[var(--muted)]" }>
        {title}
      </h2>
      {note && <p className="mt-2 font-medium">{note}</p>}

      <div className="mt-6 grid gap-10 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((m) => (
          <article key={m.id}>
            <a href={"/materials/" + m.slug} className="group block">
              <div className="relative h-44 overflow-hidden rounded-lg" style={{ backgroundColor: m.swatch }}>
                {m.image_url && (
                  <Image src={m.image_url} alt={m.name} fill sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw" className="object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
                )}
              </div>

              <div className="mt-4 flex items-baseline justify-between">
                <h3 className="text-lg font-semibold group-hover:text-[var(--clay)]">{m.name}</h3>
                <span className={"tnum text-sm " + MONO}>
                  {unitPrice(m).short}
                </span>
              </div>
            </a>

            <p className="mt-2 text-[var(--ink-soft)]">{m.blurb}</p>

            {!m.instant_bookable && unitPrice(m).priced && (
              <p className="mt-2 text-sm text-[var(--muted)]">
                Quoted by load and haul distance.
              </p>
            )}

            <div className="mt-4 flex items-center gap-4">
              <a href={"/estimate?material=" + m.slug} className={BTN}>
                Get an estimate
              </a>
              <a href={"/materials/" + m.slug} className="text-sm font-medium text-[var(--clay)]">
                Details
              </a>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
