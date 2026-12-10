"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

function inOperations(pathname: string, staff: boolean) {
  return pathname === "/ops" || pathname.startsWith("/ops/") || staff && pathname.startsWith("/orders/");
}

export function SiteHeader({ staff, storefront, operations }: { staff: boolean; storefront: ReactNode; operations: ReactNode }) {
  return inOperations(usePathname(), staff) ? operations : storefront;
}

export function StorefrontFooter({ staff, children }: { staff: boolean; children: ReactNode }) {
  return inOperations(usePathname(), staff) ? null : children;
}
