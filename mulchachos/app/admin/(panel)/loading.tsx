export default function Loading() {
  return (
    <main className="mx-auto max-w-3xl animate-pulse px-5 py-8" aria-busy="true" aria-label="Loading">
      <div className="h-8 w-44 rounded-lg bg-[var(--paper-warm)]" />
      <div className="mt-6 grid grid-cols-2 gap-3">
        <div className="h-20 rounded-xl bg-[var(--paper-warm)]" />
        <div className="h-20 rounded-xl bg-[var(--paper-warm)]" />
      </div>
      <div className="mt-6 space-y-3">
        {[0, 1, 2, 3].map((i) => <div key={i} className="h-20 rounded-xl bg-[var(--paper-warm)]" />)}
      </div>
    </main>
  );
}
