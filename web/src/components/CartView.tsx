"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ApiError, post, readCountry, setQuantity, useCart, type Country } from "@/lib/client";
import { formatPrice } from "@/lib/site";

type Priced = {
  currency: string;
  lines: { slug: string; unit_price: number; quantity: number }[];
  quantity: number;
  subtotal: number;
  discount_percent: number;
  discount: number;
  shipping: number;
  total: number;
};

export function CartView() {
  const items = useCart();
  const [country, setCountry] = useState<Country>("UK");
  const [priced, setPriced] = useState<Priced | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const key = JSON.stringify(items.map((i) => [i.slug, i.quantity]));

  useEffect(() => setCountry(readCountry() ?? "UK"), []);

  useEffect(() => {
    if (!items.length) {
      setPriced(null);
      setError("");
      return;
    }
    let live = true;
    post<Priced>("/api/v1/cart/price", { country, items: items.map((i) => ({ slug: i.slug, quantity: i.quantity })) })
      .then((p) => live && (setPriced(p), setError("")))
      .catch((e: Error) => live && (setPriced(null), setError(e.message)));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, country]);

  async function checkout() {
    setBusy(true);
    setError("");
    try {
      const r = await post<{ checkout_url: string }>("/api/v1/orders/checkout", {
        country,
        items: items.map((i) => ({ slug: i.slug, quantity: i.quantity })),
      });
      window.location.href = r.checkout_url;
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        window.location.href = "/sign-in?next=/cart";
        return;
      }
      setError((e as Error).message);
      setBusy(false);
    }
  }

  if (!items.length) {
    return <p className="empty">Your cart is empty. <Link href="/ready-made">Browse ready-made patches</Link>.</p>;
  }

  const money = (n: number) => formatPrice(n, priced?.currency ?? (country === "UK" ? "GBP" : "USD"));
  const unit = (slug: string) => priced?.lines.find((l) => l.slug === slug)?.unit_price;

  return (
    <div className="cart">
      <ul className="cart__list">
        {items.map((i) => (
          <li key={i.slug} className="cart__row">
            <Image src={i.image} alt="" width={64} height={73} className="cart__img" />
            <div className="cart__name">
              <strong>{i.name}</strong>
              {unit(i.slug) !== undefined && <span>{money(unit(i.slug)!)} each</span>}
            </div>
            <div className="qty">
              <button type="button" aria-label={`Fewer ${i.name}`} onClick={() => setQuantity(i.slug, i.quantity - 1)}>−</button>
              <span aria-live="polite">{i.quantity}</span>
              <button type="button" aria-label={`More ${i.name}`} onClick={() => setQuantity(i.slug, i.quantity + 1)}>+</button>
            </div>
            <button type="button" className="linkbtn" onClick={() => setQuantity(i.slug, 0)}>Remove</button>
          </li>
        ))}
      </ul>

      <aside className="card cart__sum" aria-label="Order summary">
        {priced ? (
          <dl>
            <div><dt>Subtotal ({priced.quantity} patches)</dt><dd>{money(priced.subtotal)}</dd></div>
            <div><dt>Discount ({priced.discount_percent}% off)</dt><dd>−{money(priced.discount)}</dd></div>
            <div><dt>Shipping</dt><dd>{money(priced.shipping)}</dd></div>
            <div className="cart__total"><dt>Total (taxes included)</dt><dd>{money(priced.total)}</dd></div>
          </dl>
        ) : (
          !error && <p>Calculating...</p>
        )}
        {error && <p className="error-text" role="alert">{error}</p>}
        <button className="btn btn--primary submit" disabled={!priced || busy} onClick={checkout}>
          {busy ? "Taking you to payment..." : "Checkout"}
        </button>
        <p className="form-note">Secure payment by Stripe. You will be asked to sign in first.</p>
      </aside>
    </div>
  );
}
