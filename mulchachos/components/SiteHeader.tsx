import Image from "next/image";
import MobileMenu from "./MobileMenu";
import TextUs from "./TextUs";

export const PHONE = "214-708-7503";

const LINK = "text-[var(--ink-soft)] hover:text-[var(--clay)]";

const CALL =
  "rounded-full bg-[var(--clay-deep)] px-4 py-2.5 text-base font-semibold " +
  "text-white sm:px-5";

export default function SiteHeader() {
  return (
    <header className="relative z-30 border-b border-[var(--line)] bg-[var(--paper)]">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-5 py-2 sm:gap-6 sm:px-6 sm:py-2.5">
        <a href="/" className="shrink-0">
          {/* The source PNG is 1024px and ~740 KB; this serves a few-KB copy at display size. */}
          <Image src="/logo.png" alt="Preston Hollow Mulchachos" width={64} height={64} priority className="h-13 w-13 sm:h-16 sm:w-16" />
        </a>

        {/* Wide screens: full text nav. */}
        <nav className="ml-auto hidden items-center gap-6 text-base sm:flex">
          <a href="/estimate" className={LINK}>Get an estimate</a>
          <a href="/past-jobs" className={LINK}>Past jobs</a>
          <a href="/materials" className={LINK}>Materials</a>
          <a href={"tel:" + PHONE} className={CALL}>{PHONE}</a>
        </nav>

        {/* Phones: text and call buttons plus the menu. */}
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2 sm:hidden">
          <TextUs className="rounded-full border-2 border-[var(--clay-deep)] px-4 py-2 text-base font-semibold text-[var(--clay-deep)]">Text</TextUs>
          <a href={"tel:" + PHONE} className={CALL} aria-label={"Call " + PHONE}>
            Call
          </a>
          <MobileMenu phone={PHONE} />
        </div>
      </div>
    </header>
  );
}
