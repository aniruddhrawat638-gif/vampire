import React, { Suspense } from "react";
import type { Metadata } from "next";
import { INITIAL_PRODUCTS } from "@/lib/catalog";
import { ProductDetailView } from "@/components/ProductDetailView";
import { getSeoProductBySlug, getSiteUrl, SITE_NAME } from "@/lib/seo";

export function generateStaticParams() {
  return INITIAL_PRODUCTS.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const product = await getSeoProductBySlug(slug);
  if (!product) {
    return {
      title: "Archive Listing",
      alternates: { canonical: `/product/${slug}` },
    };
  }

  const description =
    product.longDesc ||
    product.shortDesc ||
    `${product.title} — ${product.category} Archive with verified AES-256 credential escrow.`;
  const imageUrl = product.image || "/images/hero-vault.jpg";

  return {
    title: `${product.title} (${product.sku})`,
    description,
    alternates: {
      canonical: `/product/${product.slug}`,
    },
    openGraph: {
      title: `${product.title} | ${SITE_NAME}`,
      description,
      url: `/product/${product.slug}`,
      type: "website",
      images: [
        {
          url: imageUrl,
          alt: product.title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${product.title} | ${SITE_NAME}`,
      description,
      images: [imageUrl],
    },
  };
}

async function ProductLoader({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const product = await getSeoProductBySlug(slug);
  const siteUrl = getSiteUrl();

  const jsonLd = product
    ? {
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "BreadcrumbList",
            itemListElement: [
              {
                "@type": "ListItem",
                position: 1,
                name: "Home",
                item: siteUrl,
              },
              {
                "@type": "ListItem",
                position: 2,
                name: "All Archive",
                item: `${siteUrl}/products`,
              },
              {
                "@type": "ListItem",
                position: 3,
                name: product.title,
                item: `${siteUrl}/product/${product.slug}`,
              },
            ],
          },
          {
            "@type": "Product",
            name: product.title,
            sku: product.sku,
            category: product.category,
            description: product.longDesc || product.shortDesc,
            image: product.image.startsWith("http")
              ? product.image
              : `${siteUrl}${product.image}`,
            brand: {
              "@type": "Brand",
              name: product.platform || SITE_NAME,
            },
            offers: {
              "@type": "Offer",
              url: `${siteUrl}/product/${product.slug}`,
              priceCurrency: "USD",
              price: product.priceUsd,
              availability:
                product.stock > 0
                  ? "https://schema.org/InStock"
                  : "https://schema.org/OutOfStock",
              itemCondition: "https://schema.org/NewCondition",
            },
          },
        ],
      }
    : null;

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      )}
      <ProductDetailView slug={slug} />
    </>
  );
}

export default function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-white" />}>
      <ProductLoader params={params} />
    </Suspense>
  );
}
