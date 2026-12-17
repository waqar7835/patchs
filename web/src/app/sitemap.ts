import type { MetadataRoute } from "next";
import { BASE_URL } from "@/lib/seo";
import { getCategories } from "@/lib/server";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const cats = await getCategories("UK");
  const pages = [
    { path: "/", priority: 1 },
    { path: "/ready-made", priority: 0.9 },
    { path: "/custom-request", priority: 0.9 },
    { path: "/our-process", priority: 0.7 },
    { path: "/contact", priority: 0.5 },
    { path: "/track-order", priority: 0.3 },
    ...cats.map((c) => ({ path: `/ready-made?category=${c.slug}`, priority: 0.7 })),
  ];
  return pages.map((p) => ({ url: `${BASE_URL}${p.path}`, lastModified: new Date(), priority: p.priority }));
}
