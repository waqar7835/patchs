// Browser-side helpers: API calls, the cart (localStorage) and the chosen country (cookie).
import { useSyncExternalStore } from "react";

export type Country = "UK" | "US";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function api<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const isForm = typeof FormData !== "undefined" && init.body instanceof FormData;
  const res = await fetch(path, {
    credentials: "same-origin",
    ...init,
    headers: {
      ...(init.body && !isForm ? { "Content-Type": "application/json" } : {}),
      ...(init.headers ?? {}),
    },
  });
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    /* empty body */
  }
  if (!res.ok) {
    const detail = (data as { detail?: unknown } | null)?.detail;
    const msg = typeof detail === "string" ? detail : Array.isArray(detail) ? "Please check the form and try again." : "Something went wrong. Please try again.";
    throw new ApiError(res.status, msg);
  }
  return data as T;
}

export const post = <T,>(path: string, body?: unknown) =>
  api<T>(path, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) });

/** Only allow redirects to pages on this site. */
export function safeNext(value: string | null | undefined): string {
  if (!value || !value.startsWith("/")) return "/account";
  // Let the browser's own URL rules decide: "/\\evil.com" and "//evil.com" both lead to another site.
  const here = "https://this.invalid";
  try {
    const u = new URL(value, here);
    return u.origin === here ? u.pathname + u.search + u.hash : "/account";
  } catch {
    return "/account";
  }
}

// ------------------------------------------------------------------ country

export function readCountry(): Country | null {
  const m = document.cookie.match(/(?:^|; )pn_country=(UK|US)/);
  return m ? (m[1] as Country) : null;
}

export function writeCountry(c: Country) {
  document.cookie = `pn_country=${c}; path=/; max-age=31536000; samesite=lax`;
}

// ------------------------------------------------------------------ cart

export type CartItem = { slug: string; name: string; image: string; quantity: number };
const KEY = "pn_cart";
const EVENT = "pn-cart";
let cached: { raw: string | null; items: CartItem[] } = { raw: null, items: [] };

function readCart(): CartItem[] {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    return [];
  }
  if (raw === cached.raw) return cached.items;
  let items: CartItem[] = [];
  try {
    const parsed = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) {
      items = parsed.filter((i) => i && typeof i.slug === "string" && Number.isInteger(i.quantity) && i.quantity > 0);
    }
  } catch {
    items = [];
  }
  cached = { raw, items };
  return items;
}

function writeCart(items: CartItem[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(items));
  } catch {
    /* storage blocked: cart just won't persist */
  }
  window.dispatchEvent(new Event(EVENT));
}

export function addToCart(item: Omit<CartItem, "quantity">, quantity = 1) {
  const items = [...readCart()];
  const found = items.find((i) => i.slug === item.slug);
  if (found) found.quantity = Math.min(found.quantity + quantity, 100000);
  else items.push({ ...item, quantity });
  writeCart(items.map((i) => ({ ...i })));
}

export function setQuantity(slug: string, quantity: number) {
  writeCart(
    readCart()
      .map((i) => (i.slug === slug ? { ...i, quantity } : i))
      .filter((i) => i.quantity > 0),
  );
}

export function clearCart() {
  writeCart([]);
}

const EMPTY: CartItem[] = [];

export function useCart(): CartItem[] {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener(EVENT, cb);
      window.addEventListener("storage", cb);
      return () => {
        window.removeEventListener(EVENT, cb);
        window.removeEventListener("storage", cb);
      };
    },
    readCart,
    () => EMPTY,
  );
}

export const STATUS_LABEL: Record<string, string> = {
  pending_payment: "Waiting for payment",
  expired: "Not paid, order closed",
  packing: "Paid, preparing your order",
  paid: "Paid, preparing your order",
  packed: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
  submitted: "Request received",
  quoted: "Quote ready to approve",
  approved: "Waiting for deposit",
  deposit_paid: "Deposit paid",
  in_production: "In production",
  ready: "Finished, getting ready to bill",
  balance_due: "Balance due",
  balance_paid: "Balance paid, shipping soon",
  shipping: "Balance paid, shipping soon",
  shipped: "Shipped",
};
