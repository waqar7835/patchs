import Link from "next/link";
import { AddToCart } from "./AddToCart";
import { Pic } from "./Pic";
import { formatPrice, typeLabel, type Product } from "@/lib/site";

/** One patch in a grid. The heading level depends on the page around it. */
export function ProductCard({ product: p, heading: Heading = "h2" }: { product: Product; heading?: "h2" | "h3" }) {
  const href = `/ready-made/${p.slug}`;
  return (
    <li className="product">
      <div className="product__inner">
        {/* The name below is the link people hear; this one is only a bigger click area. */}
        <Link href={href} tabIndex={-1} aria-hidden="true">
          <Pic className="product__img" src={p.image} alt="" width={280} height={320} />
        </Link>
        <span className="tag">{typeLabel(p.type)}</span>
        <Heading className="product__name"><Link href={href}>{p.name}</Link></Heading>
        {p.price !== null && <p className="product__price">{formatPrice(p.price, p.currency)}</p>}
        <AddToCart product={p} compact />
      </div>
    </li>
  );
}
