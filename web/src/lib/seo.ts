import type { Metadata } from "next";
import { DEFAULT_SITE, type Site } from "./site";

export const BASE_URL = (process.env.SITE_URL || `https://${DEFAULT_SITE.domain}`).replace(/\/$/, "");

type PageSeo = {
  site: Site;
  title: string;
  description: string;
  path: string;
  noindex?: boolean;
  image?: { url: string; alt: string };
};

/** One line, cut at a word near the length search engines show. */
export function metaText(text: string, max = 158): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length <= max ? clean : `${clean.slice(0, max - 1).replace(/\s+\S*$/, "")}…`;
}

/** Title, description, canonical, Open Graph and Twitter tags for one page. */
export function pageMetadata({ site, title, description, path, noindex, image }: PageSeo): Metadata {
  const url = `${BASE_URL}${path}`;
  const img = image ?? { url: "/images/cluster.png", alt: `${site.name} patches` };
  const text = metaText(description);
  return {
    title,
    description: text,
    alternates: { canonical: path },
    robots: noindex ? { index: false, follow: false } : { index: true, follow: true },
    openGraph: { type: "website", siteName: site.name, title, description: text, url, images: [img], locale: "en_GB" },
    twitter: { card: "summary_large_image", title, description: text, images: [img.url] },
  };
}

export function organizationJsonLd(site: Site) {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: site.name,
    url: BASE_URL,
    logo: `${BASE_URL}${site.logo}`,
    description: `Custom embroidered and DTF patches from ${site.customMinQty} pieces, plus ready-made patches shipped from UK and US stock.`,
    areaServed: ["GB", "US"],
    ...(site.legalName && { legalName: site.legalName }),
    ...(site.address && { address: site.address }),
    ...(site.vatNumber && { vatID: site.vatNumber }),
    ...(site.email && { email: site.email }),
    ...(site.phone && { telephone: site.phone }),
  };
}

export function websiteJsonLd(site: Site) {
  return { "@context": "https://schema.org", "@type": "WebSite", name: site.name, url: BASE_URL };
}
