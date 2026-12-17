"use client";

import Link from "next/link";
import { useState } from "react";
import { addToCart } from "@/lib/client";
import type { Product } from "@/lib/site";

export function AddToCart({ product }: { product: Product }) {
  const [added, setAdded] = useState(false);
  if (product.price === null) return null;
  return (
    <div className="add">
      <button
        type="button"
        className="btn btn--small"
        onClick={() => {
          addToCart({ slug: product.slug, name: product.name, image: product.image });
          setAdded(true);
        }}
      >
        Add to cart
      </button>
      {added && (
        <span className="add__done" role="status">
          Added. <Link href="/cart">View cart</Link>
        </span>
      )}
    </div>
  );
}
