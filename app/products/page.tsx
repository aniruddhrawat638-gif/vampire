import React, { Suspense } from "react";
import type { Metadata } from "next";
import { AllProductsView } from "@/components/AllProductsView";

export const metadata: Metadata = {
  title: "All Digital Accounts & OTT Suites",
  description:
    "Browse verified Gaming Archives, high-ELO accounts, digital keys, and private 4K UHD OTT streaming suites with instant encrypted credential dispatch.",
  alternates: {
    canonical: "/products",
  },
  openGraph: {
    title: "All Digital Accounts & OTT Suites | VAMPIRE MART",
    description:
      "Browse verified Gaming Archives and private 4K UHD OTT suites with AES-256 escrow delivery.",
    url: "/products",
    type: "website",
  },
};

export default function ProductsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-white" />}>
      <AllProductsView />
    </Suspense>
  );
}
