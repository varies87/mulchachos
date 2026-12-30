"use client";

import { usePathname } from "next/navigation";

/** Visitor tracking stays off crew, quote and invoice pages: their address is a private link. */
export default function PublicOnly({ children }: { children: React.ReactNode }) {
  return /^\/(crew|quote|invoice)(\/|$)/.test(usePathname()) ? null : children;
}
