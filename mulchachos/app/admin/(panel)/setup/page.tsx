import { getAllMaterials, getPricingSettings } from "@/lib/materials";
import MaterialEditor from "@/components/admin/MaterialEditor";
import PricingEditor from "@/components/admin/PricingEditor";
import AddMaterial from "@/components/admin/AddMaterial";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const [materials, settings] = await Promise.all([
    getAllMaterials(),
    getPricingSettings(),
  ]);

  const hidden = materials.filter((m) => !m.active).length;

  return (
    <main className="mx-auto max-w-5xl px-6 py-12">
      <h1 className="font-[family-name:var(--font-display)] text-2xl font-extrabold tracking-tight">Prices</h1>
      <p className="mt-2 text-sm text-[var(--muted)]">These feed every price on the site. Changes go live as soon as you save. Tap one to open it.</p>

      <details className="mt-5 rounded-xl border border-[var(--line)]">
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 font-semibold [&::-webkit-details-marker]:hidden">
          Pricing rules
          <span className="text-sm font-normal text-[var(--muted)]">Delivery, minimums, zip codes</span>
        </summary>
        <div className="border-t border-[var(--line)] p-4"><PricingEditor settings={settings} /></div>
      </details>

      <section className="mt-10">
        <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-[family-name:var(--font-display)] text-2xl font-extrabold tracking-tight">
            Materials
          </h2>
          <p className="text-sm text-[var(--muted)]">
            {materials.length - hidden} live
            {hidden > 0 && `, ${hidden} hidden`}
          </p>
        </div>

        <AddMaterial />

        <div className="mt-6 space-y-2">
          {materials.map((m) => (
            <details key={m.id} className={"rounded-xl border border-[var(--line)] " + (m.active ? "" : "opacity-55")}>
              <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
                <i className="h-6 w-6 shrink-0 rounded-md" style={{ backgroundColor: m.swatch }} />
                <span className="min-w-0 flex-1 truncate font-semibold">{m.name}</span>
                <span className="shrink-0 text-sm text-[var(--muted)]">{m.active ? "" : "Hidden · "}${Number(m.cost_per_yard)}/yd</span>
              </summary>
              <div className="border-t border-[var(--line)] p-3"><MaterialEditor material={m} /></div>
            </details>
          ))}
        </div>

        {materials.length === 0 && (
          <p className="rounded-sm border border-dashed border-[var(--line)] p-10 text-center text-[var(--muted)]">
            No materials yet. Add your first one and it appears on the home page
            and the estimator immediately.
          </p>
        )}
      </section>
    </main>
  );
}
