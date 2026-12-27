"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { addToCart } from "@/lib/client";
import type { Product } from "@/lib/site";

/** Add to cart and Buy now. `compact` (product grids) leaves out the quantity; `buyNow={false}` leaves out Buy now. */
export function AddToCart({ product, compact = false, buyNow = true }: { product: Product; compact?: boolean; buyNow?: boolean }) {
  const router = useRouter();
  const [added, setAdded] = useState(false);
  const [qty, setQty] = useState(1);
  if (!product.available) return null;
  const max = product.in_stock;

  return (
    <div className="add">
      {!compact && (
        <label className="add__qty">Quantity
          <input
            className="input input--sm" type="number" min={1} max={max} step={1} value={qty}
            onChange={(e) => setQty(Math.max(1, Math.min(max, Math.floor(Number(e.target.value)) || 1)))}
          />
        </label>
      )}
      <button
        type="button"
        className={`btn btn--cart${compact ? " btn--small" : ""}`}
        aria-label={compact ? `Add ${product.name} to cart` : undefined}
        onClick={() => {
          addToCart({ slug: product.slug, name: product.name, image: product.image }, qty);
          setAdded(true);
        }}
      >
        <span className="add__plus" aria-hidden="true">+</span>
        <span className="add__label">Add to cart</span>
      </button>
      {buyNow && (
        <button
          type="button"
          className={`btn btn--primary${compact ? " btn--small" : ""}`}
          aria-label={compact ? `Buy ${product.name} now` : undefined}
          onClick={() => router.push(`/cart?buy=${product.slug}&qty=${qty}`)}
        >
          Buy now
        </button>
      )}
      <span className="add__done" role="status">
        {added && <>Added. <Link href="/cart">View cart</Link></>}
      </span>
    </div>
  );
}
