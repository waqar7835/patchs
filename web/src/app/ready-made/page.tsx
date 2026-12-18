import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { AddToCart } from "@/components/AddToCart";
import { Footer, Header, TopBar } from "@/components/Chrome";
import { JsonLd } from "@/components/JsonLd";
import { SeoText } from "@/components/SeoText";
import { getCategories, getCountry, getProducts } from "@/lib/server";
import { BASE_URL, pageMetadata } from "@/lib/seo";
import { SITE, formatPrice, typeLabel } from "@/lib/site";

type Props = { searchParams: Promise<{ category?: string }> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { category } = await searchParams;
  const cats = await getCategories("UK");
  const cat = cats.find((c) => c.slug === category);
  if (cat) {
    return pageMetadata({
      title: `${cat.name} patches, ready to ship | Patch Needle`,
      description: `${cat.name} ready-made patches from 1 piece. ${cat.description} Order direct and save ${SITE.directDiscount}%, shipped in ${SITE.readyMadeLeadDays} days.`.replace("  ", " "),
      path: `/ready-made?category=${cat.slug}`,
    });
  }
  return pageMetadata({
    title: "Ready-made embroidered and DTF patches, from 1 piece | Patch Needle",
    description: `Shop ready-made embroidered and DTF patches from 1 piece. Save ${SITE.directDiscount}% when you order direct, up to 50% off larger baskets. Ships in ${SITE.readyMadeLeadDays} days from UK and USA stock.`,
    path: "/ready-made",
  });
}

export default async function ReadyMadePage({ searchParams }: Props) {
  const { category } = await searchParams;
  const { country } = await getCountry();
  const [categories, products] = await Promise.all([getCategories(country), getProducts(country, category)]);
  const current = categories.find((c) => c.slug === category);

  const list = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    itemListElement: products.map((p, i) => ({
      "@type": "ListItem",
      position: i + 1,
      item: {
        "@type": "Product",
        name: p.name,
        image: `${BASE_URL}${p.image}`,
        ...(p.price !== null && {
          offers: {
            "@type": "Offer",
            priceCurrency: p.currency,
            price: (p.price / 100).toFixed(2),
            availability: "https://schema.org/InStock",
          },
        }),
      },
    })),
  };

  return (
    <div className="page">
      <JsonLd data={list} />
      <TopBar />
      <Header active="ready" />
      <main id="main">
        <section className="pagehead">
          <h1 className="pagehead__title">{current ? `${current.name} patches` : "Ready-made patches"}</h1>
          <p className="pagehead__lead">
            {current?.description || "Embroidered and DTF patches, ready to ship."} From 1 piece, {SITE.directDiscount}% off,
            rising to 50% as your basket grows. Mixed designs all count.
          </p>
        </section>

        {categories.length > 0 && (
          <nav className="chips" aria-label="Filter by category">
            <Link href="/ready-made" className={`chip${!current ? " chip--on" : ""}`} aria-current={!current ? "true" : undefined}>
              All
            </Link>
            {categories.map((c) => (
              <Link
                key={c.slug}
                href={`/ready-made?category=${c.slug}`}
                className={`chip${current?.slug === c.slug ? " chip--on" : ""}`}
                aria-current={current?.slug === c.slug ? "true" : undefined}
              >
                {c.name} <span className="chip__n">{c.count}</span>
              </Link>
            ))}
          </nav>
        )}

        {products.length === 0 ? (
          <p className="empty">No patches in this category right now. <Link href="/ready-made">See all ready-made patches</Link>.</p>
        ) : (
          <ul className="products">
            {products.map((p) => (
              <li key={p.slug} className="product">
                <div className="product__inner">
                  <Image className="product__img" src={p.image} alt={`${p.name} patch`} width={140} height={160} />
                  <span className="tag">{typeLabel(p.type)}</span>
                  <h2 className="product__name"><Link href={`/ready-made/${p.slug}`}>{p.name}</Link></h2>
                  <p className="product__price">{formatPrice(p.price, p.currency)}</p>
                  <AddToCart product={p} />
                </div>
              </li>
            ))}
          </ul>
        )}

        <SeoText title="Ready-made patches that ship fast">
          <p>
            Every ready-made patch here is in stock and ships in {SITE.readyMadeLeadDays} days. Prices include taxes, and the
            stock shown is the stock we hold in your country, so what you see is what we can send.
          </p>
          <p>
            The more you buy, the less each patch costs: {SITE.directDiscount}% off from 1 piece, 15% from 5, 25% from 10, 35%
            from 25 and 50% from 50 pieces, counted across your whole basket. Want your own artwork instead?{" "}
            <Link href="/custom-request">Start a custom patch request</Link>; custom orders start at {SITE.customMinQty} pieces.
          </p>
        </SeoText>
      </main>
      <Footer />
    </div>
  );
}
