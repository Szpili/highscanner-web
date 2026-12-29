"use client";
import { usePathname } from "next/navigation";
import { Analytics } from "@vercel/analytics/next";

export default function SiteAnalytics() {
  return usePathname().startsWith("/premium") ? null : <Analytics />;
}
