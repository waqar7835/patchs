import type { MetadataRoute } from "next";
import { BASE_URL } from "@/lib/seo";
import { getCategories, getProducts } from "@/lib/server";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // A patch or category sold in only one of the two countries is listed too.
  const [ukCats, usCats, ukProducts, usProducts] = await Promise.all([
    getCategories("UK"), getCategories("US"), getProducts("UK"), getProducts("US"),
  ]);
  const products = new Map([...ukProducts, ...usProducts].map((p) => [p.slug, p]));
  const cats = new Set([...ukCats, ...usCats].map((c) => c.slug));
  return [
    { url: `${BASE_URL}/`, priority: 1 },
    { url: `${BASE_URL}/ready-made`, priority: 0.9 },
    { url: `${BASE_URL}/custom-request`, priority: 0.9 },
    { url: `${BASE_URL}/our-process`, priority: 0.7 },
    { url: `${BASE_URL}/contact`, priority: 0.5 },
    { url: `${BASE_URL}/terms`, priority: 0.2 },
    { url: `${BASE_URL}/privacy`, priority: 0.2 },
    ...[...products.values()].map((p) => ({ url: `${BASE_URL}/ready-made/${p.slug}`, priority: 0.8, images: [`${BASE_URL}${p.image}`] })),
    ...[...cats].map((slug) => ({ url: `${BASE_URL}/ready-made?category=${slug}`, priority: 0.7 })),
  ];
}
