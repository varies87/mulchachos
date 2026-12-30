"use client";

import { usePathname } from "next/navigation";

/** Visitor tracking stays off crew pages: their address is the worker's private link. */
export default function PublicOnly({ children }: { children: React.ReactNode }) {
  return usePathname().startsWith("/crew") ? null : children;
}
