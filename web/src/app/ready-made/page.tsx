import type { Metadata } from "next";
import Link from "next/link";
import { Footer, Header, TopBar } from "@/components/Chrome";
import { ProductCard } from "@/components/ProductCard";
import { JsonLd } from "@/components/JsonLd";
import { SeoText } from "@/components/SeoText";
import { getCategories, getCountry, getProducts, getSite } from "@/lib/server";
import { BASE_URL, pageMetadata } from "@/lib/seo";

type Props = { searchParams: Promise<{ category?: string }> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { category } = await searchParams;
  const [SITE, uk, us] = await Promise.all([getSite(), getCategories("UK"), getCategories("US")]);
  const cat = [...uk, ...us].find((c) => c.slug === category);
  if (cat) {
    return pageMetadata({
      site: SITE,
      title: `${cat.name} patches, ready to ship | ${SITE.name}`,
      description: `${cat.name} ready-made patches from 1 piece. ${cat.description} Order direct and save ${SITE.directDiscount}%, shipped in ${SITE.readyMadeLeadDays} days.`,
      path: `/ready-made?category=${cat.slug}`,
    });
  }
  return pageMetadata({
    site: SITE,
    title: `Ready-made embroidered and DTF patches, from 1 piece | ${SITE.name}`,
    description: `Shop ready-made embroidered and DTF patches from 1 piece. Save ${SITE.directDiscount}% when you order direct, up to ${SITE.maxDiscount}% off larger baskets. Ships in ${SITE.readyMadeLeadDays} days from UK and USA stock.`,
    path: "/ready-made",
  });
}

export default async function ReadyMadePage({ searchParams }: Props) {
  const { category } = await searchParams;
  const { country } = await getCountry();
  const [SITE, categories, products] = await Promise.all([getSite(), getCategories(country), getProducts(country, { category })]);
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
        url: `${BASE_URL}/ready-made/${p.slug}`,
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
            rising to {SITE.maxDiscount}% as your basket grows. Mixed designs all count.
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
          <p className="empty">
            {category
              ? <>No patches in this category right now. <Link href="/ready-made">See all ready-made patches</Link>.</>
              : <>New patches are on their way. Meanwhile, <Link href="/custom-request">start a custom request</Link>.</>}
          </p>
        ) : (
          <ul className="products">
            {products.map((p) => <ProductCard key={p.slug} product={p} />)}
          </ul>
        )}

        <SeoText title="Ready-made patches that ship fast">
          <p>
            Every ready-made patch here is in stock and ships in {SITE.readyMadeLeadDays} days. Prices include taxes, and the
            stock shown is the stock we hold in your country, so what you see is what we can send.
          </p>
          <p>
            The more you buy, the less each patch costs: {SITE.tiers.map((t) => `${t.percent}% off from ${t.min}`).join(", ")}{" "}
            {SITE.tiers.at(-1)?.min === 1 ? "piece" : "pieces"}, counted across your whole basket. Want your own artwork instead?{" "}
            <Link href="/custom-request">Start a custom patch request</Link>; custom orders start at {SITE.customMinQty} pieces.
          </p>
        </SeoText>
      </main>
      <Footer />
    </div>
  );
}
