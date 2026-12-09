import { cacheLife } from "next/cache";
import { INITIAL_PRODUCTS, Product } from "@/lib/catalog";
import { getDatabaseIfAvailable } from "@/lib/mongodb";

export const SITE_NAME = "VAMPIRE MART";
export const SITE_TAGLINE = "Curated Digital Archive House";
export const SITE_DESCRIPTION =
  "Curated Gaming Archives, High-ELO Accounts, and Private 4K UHD OTT Suites with AES-256 encrypted credential escrow, instant automated dispatch, and UPI & Crypto checkout.";

export function getSiteUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.SITE_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "") ||
    "https://vampiremart.in";
  return raw.trim().replace(/\/+$/, "");
}

export async function getSeoPublishedProducts(): Promise<Product[]> {
  "use cache";
  cacheLife("minutes");

  try {
    const { db } = await getDatabaseIfAvailable();
    if (!db) return INITIAL_PRODUCTS;

    const docs = await db
      .collection<Product>("products")
      .find(
        { $or: [{ status: "published" as const }, { status: { $exists: false } }] },
        { projection: { _id: 0 } }
      )
      .sort({ createdAt: -1 })
      .toArray();

    return docs.length > 0 ? docs : INITIAL_PRODUCTS;
  } catch {
    return INITIAL_PRODUCTS;
  }
}

export async function getSeoProductBySlug(
  slug: string
): Promise<Product | null> {
  "use cache";
  cacheLife("minutes");

  const products = await getSeoPublishedProducts();
  return (
    products.find((p) => p.slug === slug) ??
    INITIAL_PRODUCTS.find((p) => p.slug === slug) ??
    products[0] ??
    null
  );
}
