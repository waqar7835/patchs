import { SAMPLE_PRODUCTS, type Product } from "./site";

const API_URL = process.env.API_URL ?? "http://localhost:8000";

type ApiProduct = Product & { in_stock: number };

/** Ready-made patches for a country. Falls back to samples if the API is down. */
export async function getProducts(country: "UK" | "US" = "UK"): Promise<Product[]> {
  try {
    const res = await fetch(`${API_URL}/api/v1/products?country=${country}`, {
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) throw new Error(`API ${res.status}`);
    const data = (await res.json()) as ApiProduct[];
    return data.length ? data : SAMPLE_PRODUCTS;
  } catch {
    return SAMPLE_PRODUCTS;
  }
}
