"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ApiError, post, readCountry, setQuantity, useCart, type CartItem, type Country } from "@/lib/client";
import { formatPrice } from "@/lib/site";
import { Pic } from "./Pic";

type Priced = {
  currency: string;
  lines: { slug: string; name: string; image: string; in_stock: number; unit_price: number; quantity: number }[];
  quantity: number;
  subtotal: number;
  discount_percent: number;
  discount: number;
  shipping: number;
  total: number;
};

/** The saved cart, or with ?buy=<patch>&qty=<n> just that one patch (Buy now). */
export function CartView() {
  const params = useSearchParams();
  const buy = params.get("buy");
  const cart = useCart();
  const [buyQty, setBuyQty] = useState(() => Math.max(1, Math.floor(Number(params.get("qty"))) || 1));
  const [country, setCountry] = useState<Country | null>(null);
  const [priced, setPriced] = useState<Priced | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const line = (slug: string) => priced?.lines.find((l) => l.slug === slug);
  const items: CartItem[] = buy
    ? [{ slug: buy, name: line(buy)?.name ?? "", image: line(buy)?.image ?? "", quantity: buyQty }]
    : cart;
  const change = (slug: string, quantity: number) => (buy ? setBuyQty(Math.max(1, quantity)) : setQuantity(slug, quantity));
  const wanted = items.map((i) => ({ slug: i.slug, quantity: i.quantity }));
  const key = JSON.stringify(wanted);

  useEffect(() => {
    const read = () => setCountry(readCountry() ?? "UK");
    read();
    // The country can be changed in the header while the cart is open.
    window.addEventListener("pn-country", read);
    return () => window.removeEventListener("pn-country", read);
  }, []);

  useEffect(() => {
    if (!country) return;
    if (key === "[]") {
      setPriced(null);
      setError("");
      return;
    }
    let live = true;
    post<Priced>("/api/v1/cart/price", { country, items: JSON.parse(key) })
      .then((p) => live && (setPriced(p), setError("")))
      .catch((e: Error) => live && (setPriced(null), setError(e.message)));
    return () => {
      live = false;
    };
  }, [key, country]);

  // Coming back from the payment page with the browser's Back button restores the old page state.
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => e.persisted && setBusy(false);
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);

  async function checkout() {
    setBusy(true);
    setError("");
    try {
      const r = await post<{ checkout_url: string }>("/api/v1/orders/checkout", { country, items: wanted, buy_now: Boolean(buy) });
      window.location.href = r.checkout_url;
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        const back = buy ? `/cart?buy=${encodeURIComponent(buy)}&qty=${buyQty}` : "/cart";
        window.location.href = `/sign-in?next=${encodeURIComponent(back)}`;
        return;
      }
      setError((e as Error).message);
      setBusy(false);
    }
  }

  if (!items.length) {
    return <p className="empty">Your cart is empty. <Link href="/ready-made">Browse ready-made patches</Link>.</p>;
  }

  const money = (n: number) => formatPrice(n, priced?.currency ?? "GBP");

  return (
    <div className="cart">
      <ul className="cart__list">
        {items.map((i) => {
          const l = line(i.slug);
          const name = i.name || i.slug;
          return (
            <li key={i.slug} className="cart__row">
              {i.image && <Pic src={i.image} alt="" width={64} height={73} className="cart__img" />}
              <div className="cart__name">
                <strong><Link href={`/ready-made/${i.slug}`}>{name}</Link></strong>
                {l && <span>{money(l.unit_price)} each</span>}
              </div>
              <div className="qty">
                <button type="button" aria-label={`Fewer ${name}`} disabled={Boolean(buy) && i.quantity <= 1} onClick={() => change(i.slug, i.quantity - 1)}>−</button>
                <span aria-live="polite">{i.quantity}</span>
                <button type="button" aria-label={`More ${name}`} disabled={l && i.quantity >= l.in_stock} onClick={() => change(i.slug, i.quantity + 1)}>+</button>
              </div>
              {!buy && <button type="button" className="linkbtn" onClick={() => change(i.slug, 0)}>Remove</button>}
            </li>
          );
        })}
      </ul>

      <aside className="card cart__sum" aria-label="Order summary">
        {priced ? (
          <dl>
            <div><dt>Subtotal ({priced.quantity} {priced.quantity === 1 ? "patch" : "patches"})</dt><dd>{money(priced.subtotal)}</dd></div>
            {priced.discount > 0 && <div><dt>Discount ({priced.discount_percent}% off)</dt><dd>−{money(priced.discount)}</dd></div>}
            <div><dt>Shipping</dt><dd>{money(priced.shipping)}</dd></div>
            <div className="cart__total"><dt>Total (taxes included)</dt><dd>{money(priced.total)}</dd></div>
          </dl>
        ) : (
          !error && <p>Calculating...</p>
        )}
        {error && <p className="error-text" role="alert">{error}</p>}
        <button className="btn btn--primary submit" disabled={!priced || busy} onClick={checkout}>
          {busy ? "Taking you to payment..." : "Pay securely"}
        </button>
        <p className="form-note">Secure payment by Stripe. You will be asked to sign in first. We hold your patches for 30 minutes while you pay.</p>
        {buy && <p className="form-note"><Link href="/cart">Go to my cart instead</Link></p>}
      </aside>
    </div>
  );
}
