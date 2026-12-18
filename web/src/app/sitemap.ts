import type { MetadataRoute } from "next";
import { BASE_URL } from "@/lib/seo";
import { getCategories, getProducts } from "@/lib/server";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [cats, products] = await Promise.all([getCategories("UK"), getProducts("UK")]);
  const pages = [
    { path: "/", priority: 1 },
    { path: "/ready-made", priority: 0.9 },
    { path: "/custom-request", priority: 0.9 },
    { path: "/our-process", priority: 0.7 },
    { path: "/contact", priority: 0.5 },
    { path: "/track-order", priority: 0.3 },
    { path: "/terms", priority: 0.2 },
    { path: "/privacy", priority: 0.2 },
    ...products.filter((p) => p.price !== null).map((p) => ({ path: `/ready-made/${p.slug}`, priority: 0.8 })),
    ...cats.map((c) => ({ path: `/ready-made?category=${c.slug}`, priority: 0.7 })),
  ];
  return pages.map((p) => ({ url: `${BASE_URL}${p.path}`, lastModified: new Date(), priority: p.priority }));
}
