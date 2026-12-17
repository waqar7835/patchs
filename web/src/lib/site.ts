// Business facts shown in the storefront. The API exposes the same values at
// /api/v1/config; these are the fallbacks used when the API is not reachable.

export const SITE = {
  name: "Patch Needle",
  domain: "patchneedle.com",
  customMinQty: 100,
  customLeadDays: "20 to 25",
  readyMadeLeadDays: "2 to 3",
  depositPercent: 30,
  directDiscount: 10,
} as const;

export const DISCOUNT_TIERS = [
  { min: 1, percent: 10 },
  { min: 5, percent: 15 },
  { min: 10, percent: 25 },
  { min: 25, percent: 35 },
  { min: 50, percent: 50 },
] as const;

export type Product = {
  slug: string;
  name: string;
  type: "embroidered" | "dtf";
  image: string;
  price: number | null;
  currency: string;
  category?: string | null;
};

export const SAMPLE_PRODUCTS: Product[] = [
  { slug: "mountain-explorer", name: "Mountain Explorer", type: "embroidered", image: "/images/prod1.jpg", price: null, currency: "GBP" },
  { slug: "classic-skull", name: "Classic Skull", type: "embroidered", image: "/images/prod2.jpg", price: null, currency: "GBP" },
  { slug: "wildflower", name: "Wildflower", type: "dtf", image: "/images/prod3.jpg", price: null, currency: "GBP" },
  { slug: "campfire-badge", name: "Campfire Badge", type: "embroidered", image: "/images/prod4.jpg", price: null, currency: "GBP" },
];

export function typeLabel(type: Product["type"]): string {
  return type === "dtf" ? "DTF Print" : "Embroidered";
}

export function formatPrice(price: number | null, currency: string): string {
  if (price === null) return "[PRICE]";
  return new Intl.NumberFormat(currency === "GBP" ? "en-GB" : "en-US", {
    style: "currency",
    currency,
  }).format(price / 100);
}
