"use client";

import { usePathname } from "next/navigation";

/** Visitor tracking stays off crew and invoice pages: their address is a private link. */
export default function PublicOnly({ children }: { children: React.ReactNode }) {
  return /^\/(crew|invoice)(\/|$)/.test(usePathname()) ? null : children;
}
