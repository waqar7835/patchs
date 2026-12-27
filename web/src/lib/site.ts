// Shapes and helpers shared by server and browser code. The business values themselves come from
// the back office (getSite in server.ts); DEFAULT_SITE is only used while the API cannot be reached.

export type Tier = { min: number; percent: number };

export type Site = {
  name: string;
  domain: string;
  legalName: string;
  address: string;
  companyNumber: string;
  vatNumber: string;
  email: string;
  phone: string;
  whatsapp: string;
  logo: string;
  icon: string;
  returnsPolicy: string;
  retentionPolicy: string;
  legalUpdated: string | null;
  customMinQty: number;
  customLeadDays: string;
  readyMadeLeadDays: string;
  depositPercent: number;
  tiers: Tier[];
  /** Discount on a single piece, and the biggest one. */
  directDiscount: number;
  maxDiscount: number;
};

// Raise ?v= when replacing these files, or browsers keep showing the old picture.
export const DEFAULT_LOGO = "/images/logo.png?v=2";
export const DEFAULT_ICON = "/images/icon.png?v=2";

export const DEFAULT_SITE: Site = {
  name: "Patch Needle",
  domain: "patchneedle.com",
  legalName: "",
  address: "",
  companyNumber: "",
  vatNumber: "",
  email: "",
  phone: "",
  whatsapp: "",
  logo: DEFAULT_LOGO,
  icon: "",
  returnsPolicy: "",
  retentionPolicy: "",
  legalUpdated: null,
  customMinQty: 100,
  customLeadDays: "20 to 25",
  readyMadeLeadDays: "2 to 3",
  depositPercent: 30,
  tiers: [
    { min: 1, percent: 10 },
    { min: 5, percent: 15 },
    { min: 10, percent: 25 },
    { min: 25, percent: 35 },
    { min: 50, percent: 50 },
  ],
  directDiscount: 10,
  maxDiscount: 50,
};

export type Product = {
  slug: string;
  name: string;
  type: "embroidered" | "dtf";
  image: string;
  price: number | null;
  currency: string;
  in_stock: number;
  category: string | null;
  description: string;
  available: boolean;
  available_in: ("UK" | "US")[];
};

export function typeLabel(type: Product["type"]): string {
  return type === "dtf" ? "DTF Print" : "Embroidered";
}

/** For the middle of a sentence or title: "embroidered patch", "DTF patch". */
export function typeWord(type: Product["type"]): string {
  return type === "dtf" ? "DTF" : "embroidered";
}

export function formatPrice(price: number, currency: string): string {
  return new Intl.NumberFormat(currency === "GBP" ? "en-GB" : "en-US", {
    style: "currency",
    currency,
  }).format(price / 100);
}

/** Pictures uploaded in the back office are already resized, so they skip Next's image optimizer. */
export const isUpload = (src: string) => src.startsWith("/api/");
