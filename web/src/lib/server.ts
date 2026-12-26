import { cookies } from "next/headers";
import type { Country } from "./client";
import { DEFAULT_LOGO, DEFAULT_SITE, type Product, type Site } from "./site";

export const API_URL = process.env.API_URL ?? "http://localhost:8000";

/** Everything read from the API carries this tag; /refresh-shop clears it after an admin change. */
export const SHOP_TAG = "shop";

export async function getCountry(): Promise<{ country: Country; chosen: boolean }> {
  const v = (await cookies()).get("pn_country")?.value;
  return v === "US" || v === "UK" ? { country: v, chosen: true } : { country: "UK", chosen: false };
}

export type Category = { slug: string; name: string; description: string; count: number };

/** null = the API said "not found". Throws when the API cannot be reached. */
async function load<T>(path: string, revalidate: number): Promise<T | null> {
  const res = await fetch(`${API_URL}${path}`, { next: { revalidate, tags: [SHOP_TAG] }, signal: AbortSignal.timeout(8000) });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`API answered ${res.status} for ${path}`);
  return (await res.json()) as T;
}

async function loadOr<T>(path: string, fallback: T, revalidate = 30): Promise<T> {
  try {
    return (await load<T>(path, revalidate)) ?? fallback;
  } catch {
    return fallback;
  }
}

type ApiSite = {
  trading_name: string; legal_name: string; address: string; company_number: string; vat_number: string;
  contact_email: string; phone: string; whatsapp: string; logo: string; icon: string;
  returns_policy: string; retention_policy: string; legal_updated: string | null;
  ready_min_days: number; ready_max_days: number; custom_min_qty: number; custom_min_days: number;
  custom_max_days: number; deposit_percent: number; discount_tiers: { min_quantity: number; percent: number }[];
};

const range = (a: number, b: number) => (a === b ? `${a}` : `${a} to ${b}`);

/** Business details and rules, managed in the back office under Settings. */
export async function getSite(): Promise<Site> {
  const s = await loadOr<ApiSite | null>("/api/v1/site", null);
  if (!s) return DEFAULT_SITE;
  const tiers = s.discount_tiers.map((t) => ({ min: t.min_quantity, percent: t.percent }));
  return {
    name: s.trading_name,
    domain: DEFAULT_SITE.domain,
    legalName: s.legal_name,
    address: s.address,
    companyNumber: s.company_number,
    vatNumber: s.vat_number,
    email: s.contact_email,
    phone: s.phone,
    whatsapp: s.whatsapp,
    logo: s.logo || DEFAULT_LOGO,
    icon: s.icon,
    returnsPolicy: s.returns_policy,
    retentionPolicy: s.retention_policy,
    legalUpdated: s.legal_updated,
    customMinQty: s.custom_min_qty,
    customLeadDays: range(s.custom_min_days, s.custom_max_days),
    readyMadeLeadDays: range(s.ready_min_days, s.ready_max_days),
    depositPercent: s.deposit_percent,
    tiers,
    directDiscount: tiers.filter((t) => t.min <= 1).at(-1)?.percent ?? 0,
    maxDiscount: Math.max(0, ...tiers.map((t) => t.percent)),
  };
}

/** Ready-made patches that can be bought in a country. */
export async function getProducts(country: Country, opts: { category?: string; featured?: boolean } = {}): Promise<Product[]> {
  const q = new URLSearchParams({ country });
  if (opts.category) q.set("category", opts.category);
  if (opts.featured) q.set("featured", "true");
  return loadOr<Product[]>(`/api/v1/products?${q}`, []);
}

export async function getCategories(country: Country): Promise<Category[]> {
  return loadOr<Category[]>(`/api/v1/categories?country=${country}`, []);
}

/**
 * null means the patch does not exist (a real 404). If the API is down this throws instead, so
 * search engines see a temporary error and do not drop the page.
 */
export async function getProduct(country: Country, slug: string): Promise<Product | null> {
  return load<Product>(`/api/v1/products/${encodeURIComponent(slug)}?country=${country}`, 30);
}
