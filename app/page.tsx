import React, { Suspense } from "react";
import type { Metadata } from "next";
import { StorefrontHome } from "@/components/StorefrontHome";
import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/seo";

export const metadata: Metadata = {
  title: `${SITE_NAME} — Curated Gaming Archives & 4K OTT Suites`,
  description: SITE_DESCRIPTION,
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: `${SITE_NAME} — Curated Gaming Archives & 4K OTT Suites`,
    description: SITE_DESCRIPTION,
    url: "/",
    type: "website",
  },
};

export default function HomePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-white" />}>
      <StorefrontHome />
    </Suspense>
  );
}
