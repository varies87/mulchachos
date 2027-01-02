/** Two promises, big enough to read while scrolling. */
export default function Promise() {
  return (
    <section className="mx-auto max-w-6xl px-6 py-12 sm:py-16">
      <h2 className="text-lg font-semibold text-[var(--clay-deep)]">The Mulchacho promise</h2>
      <div className="mt-3 grid gap-5 font-[family-name:var(--font-display)] text-3xl font-extrabold leading-tight sm:text-4xl md:grid-cols-2 md:gap-12">
        <p>We show up when we say.</p>
        <p>If it&apos;s not right, we come back.</p>
      </div>
      <p className="mt-5 text-[var(--ink-soft)]">And we&apos;re insured.</p>
    </section>
  );
}
