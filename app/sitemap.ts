import type { MetadataRoute } from "next";
import { getSeoPublishedProducts, getSiteUrl } from "@/lib/seo";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();
  const products = await getSeoPublishedProducts();
  const now = new Date();

  const productEntries: MetadataRoute.Sitemap = products.map((product) => ({
    url: `${siteUrl}/product/${encodeURIComponent(product.slug)}`,
    lastModified: now,
    changeFrequency: "daily",
    priority: product.featured ? 0.9 : 0.8,
  }));

  return [
    {
      url: siteUrl,
      lastModified: now,
      changeFrequency: "daily",
      priority: 1.0,
    },
    {
      url: `${siteUrl}/products`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.9,
    },
    ...productEntries,
  ];
}
