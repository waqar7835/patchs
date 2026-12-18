import { cookies } from "next/headers";
import type { Country } from "./client";
import { SAMPLE_PRODUCTS, type Product } from "./site";

const API_URL = process.env.API_URL ?? "http://localhost:8000";

export async function getCountry(): Promise<{ country: Country; chosen: boolean }> {
  const v = (await cookies()).get("pn_country")?.value;
  return v === "US" || v === "UK" ? { country: v, chosen: true } : { country: "UK", chosen: false };
}

export type Category = { slug: string; name: string; description: string; count: number };

async function get<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${API_URL}${path}`, { next: { revalidate: 60 }, signal: AbortSignal.timeout(2500) });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

/** Ready-made patches for a country (optionally one category). Samples show if the API is down. */
export async function getProducts(country: Country, category?: string): Promise<Product[]> {
  const q = `country=${country}${category ? `&category=${encodeURIComponent(category)}` : ""}`;
  const data = await get<Product[]>(`/api/v1/products?${q}`);
  if (data === null) return category ? [] : SAMPLE_PRODUCTS;
  return data.length || category ? data : SAMPLE_PRODUCTS;
}

export async function getCategories(country: Country): Promise<Category[]> {
  return (await get<Category[]>(`/api/v1/categories?country=${country}`)) ?? [];
}

export async function getProduct(country: Country, slug: string): Promise<Product | null> {
  return get<Product>(`/api/v1/products/${encodeURIComponent(slug)}?country=${country}`);
}
