export interface HomeBanner {
  heroImage: string;
  heroEyebrow: string;
  heroTitle: string;
  heroCtaText: string;
  heroCtaLink: string;
  announcementEnabled: boolean;
  announcementText: string;
}

export const DEFAULT_HOME_BANNER: HomeBanner = {
  heroImage: "/images/hero-vault.jpg",
  heroEyebrow: "",
  heroTitle: "The Vault",
  heroCtaText: "EXPLORE NEW DROPS",
  heroCtaLink: "#catalogue",
  announcementEnabled: false,
  announcementText:
    "VERIFIED ESCROW TRANSFER · INSTANT CREDENTIAL DISPATCH · 24/7 CONCIERGE",
};
