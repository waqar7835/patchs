import type { Metadata } from "next";
import { SITE } from "./site";

export const BASE_URL = (process.env.SITE_URL || `https://${SITE.domain}`).replace(/\/$/, "");

type PageSeo = {
  title: string;
  description: string;
  path: string;
  noindex?: boolean;
  image?: string;
};

/** Title, description, canonical, Open Graph and Twitter tags for one page. */
export function pageMetadata({ title, description, path, noindex, image }: PageSeo): Metadata {
  const url = `${BASE_URL}${path}`;
  const img = image ?? "/images/cluster.png";
  return {
    title,
    description,
    alternates: { canonical: path },
    robots: noindex ? { index: false, follow: false } : { index: true, follow: true },
    openGraph: {
      type: "website",
      siteName: SITE.name,
      title,
      description,
      url,
      images: [{ url: img, alt: `${SITE.name} patches` }],
      locale: "en_GB",
    },
    twitter: { card: "summary_large_image", title, description, images: [img] },
  };
}

export const ORGANIZATION_JSONLD = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: SITE.name,
  url: BASE_URL,
  logo: `${BASE_URL}/images/logo.png`,
  description:
    "Custom embroidered and DTF patches from 100 pieces, plus ready-made patches shipped from UK and US stock.",
  areaServed: ["GB", "US"],
};

export const WEBSITE_JSONLD = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: SITE.name,
  url: BASE_URL,
};
