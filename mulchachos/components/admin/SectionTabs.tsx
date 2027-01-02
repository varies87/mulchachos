"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// Pages that belong together share one spot in the menu and these tabs.
export const SECTIONS: Record<string, { href: string; label: string; quiet?: boolean }[]> = {
  people: [
    { href: "/admin/clients", label: "Everyone" },
    { href: "/admin/quotes", label: "Quotes" },
    { href: "/admin/spring", label: "Reorder" },
    { href: "/admin/map", label: "Map", quiet: true }, // reached from the bottom of People, so it only shows as a tab while he is on it
  ],
  schedule: [
    { href: "/admin/schedule", label: "Calendar" },
    { href: "/admin/crew", label: "Crew" },
  ],
  setup: [
    { href: "/admin/setup", label: "Prices" },
    { href: "/admin/photos", label: "Photos" },
    { href: "/admin/testimonials", label: "Reviews" },
    { href: "/admin/password", label: "Password" },
  ],
};

/** Shown by the layout above any page that is part of a group. */
export default function SectionTabs() {
  const path = usePathname();
  const tabs = Object.values(SECTIONS).find((s) => s.some((t) => t.href === path));
  if (!tabs) return null;
  return (
    <nav aria-label="Section" className="mx-auto flex max-w-3xl gap-1 overflow-x-auto pl-5 pr-16 pt-6 md:pr-5">
      {tabs.filter((t) => !t.quiet || t.href === path).map((t) => {
        const on = t.href === path;
        return (
          <Link key={t.href} href={t.href} aria-current={on ? "page" : undefined} className={"shrink-0 rounded-lg px-3.5 py-2.5 text-sm " + (on ? "bg-[var(--paper-deep)] font-semibold" : "text-[var(--muted)]")}>
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
