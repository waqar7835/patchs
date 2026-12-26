import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AddToCart } from "@/components/AddToCart";
import { Footer, Header, TopBar } from "@/components/Chrome";
import { CountrySwitch } from "@/components/CountrySwitch";
import { Paragraphs } from "@/components/LegalPage";
import { Pic } from "@/components/Pic";
import { ProductCard } from "@/components/ProductCard";
import { JsonLd } from "@/components/JsonLd";
import { SeoText } from "@/components/SeoText";
import { getCategories, getCountry, getProduct, getProducts, getSite } from "@/lib/server";
import { BASE_URL, pageMetadata } from "@/lib/seo";
import { formatPrice, typeLabel, typeWord, type Product } from "@/lib/site";

type Props = { params: Promise<{ slug: string }> };

const TYPE_TEXT: Record<Product["type"], string> = {
  embroidered: "stitched in thread for a classic, textured finish",
  dtf: "printed with direct to film (DTF) transfer for sharp detail and full colour",
};

/** The admin's own text, or a sentence built from what we know about the patch. */
function describe(p: Product): string {
  return p.description || `The ${p.name} is a ready-made ${typeWord(p.type)} patch, ${TYPE_TEXT[p.type]}.`;
}

/**
 * The patch as sold in the visitor's country. Someone who has not chosen one yet (search engines
 * never do) sees the country where it can be bought, so a USA-only patch still shows its price.
 */
async function findProduct(slug: string) {
  const { country, chosen } = await getCountry();
  const product = await getProduct(country, slug);
  const other = product?.available_in[0];
  if (!chosen && product && !product.available && other) return { product: await getProduct(other, slug), country: other };
  return { product, country };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const [site, { product: p }] = await Promise.all([getSite(), findProduct(slug)]);
  if (!p) return { title: "Patch not found", robots: { index: false } };
  const full = `${describe(p)} Buy from 1 piece, ships in ${site.readyMadeLeadDays} days with tracking.`;
  return pageMetadata({
    site,
    title: `${p.name} ${typeWord(p.type)} patch | ${site.name}`,
    description: full.length <= 158 ? full : describe(p),
    path: `/ready-made/${p.slug}`,
    image: { url: p.image, alt: `${p.name} patch` },
  });
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const [SITE, { product: p, country }] = await Promise.all([getSite(), findProduct(slug)]);
  if (!p) notFound();

  const [categories, siblings] = await Promise.all([getCategories(country), getProducts(country, { category: p.category ?? undefined })]);
  const cat = categories.find((c) => c.slug === p.category);
  const related = siblings.filter((s) => s.slug !== p.slug).slice(0, 4);
  const here = country === "UK" ? "the UK" : "the USA";
  const elsewhere = p.available_in.find((c) => c !== country);

  const jsonld = [
    {
      "@context": "https://schema.org",
      "@type": "Product",
      name: p.name,
      sku: p.slug,
      url: `${BASE_URL}/ready-made/${p.slug}`,
      image: [`${BASE_URL}${p.image}`],
      description: describe(p),
      ...(cat && { category: cat.name }),
      brand: { "@type": "Brand", name: SITE.name },
      ...(p.price !== null && {
        offers: {
          "@type": "Offer",
          url: `${BASE_URL}/ready-made/${p.slug}`,
          priceCurrency: p.currency,
          price: (p.price / 100).toFixed(2),
          availability: `https://schema.org/${p.available ? "InStock" : "OutOfStock"}`,
          itemCondition: "https://schema.org/NewCondition",
          eligibleRegion: country === "UK" ? "GB" : "US",
          seller: { "@type": "Organization", name: SITE.name },
        },
      }),
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: BASE_URL },
        { "@type": "ListItem", position: 2, name: "Ready-made", item: `${BASE_URL}/ready-made` },
        { "@type": "ListItem", position: 3, name: p.name, item: `${BASE_URL}/ready-made/${p.slug}` },
      ],
    },
  ];

  return (
    <div className="page">
      {jsonld.map((d, i) => <JsonLd key={i} data={d} />)}
      <TopBar />
      <Header active="ready" />
      <main id="main">
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link href="/">Home</Link> / <Link href="/ready-made">Ready-made</Link>
          {cat && <> / <Link href={`/ready-made?category=${cat.slug}`}>{cat.name}</Link></>} / <span aria-current="page">{p.name}</span>
        </nav>

        <section className="pdp">
          <div className="pdp__img">
            <Pic src={p.image} alt={`${p.name} ${typeWord(p.type)} patch`} width={420} height={480} priority />
          </div>
          <div>
            <span className="tag">{typeLabel(p.type)}</span>
            <h1 className="pagehead__title" style={{ marginTop: 12 }}>{p.name}</h1>
            {p.price !== null && (
              <p className="pdp__price">{formatPrice(p.price, p.currency)} <small>each, taxes included</small></p>
            )}
            {p.available ? (
              <AddToCart product={p} />
            ) : (
              <div className="pdp__out">
                <p><strong>{p.price === null ? `Not sold in ${here}` : `Sold out in ${here}`}.</strong>{" "}
                  {elsewhere && `It is in stock in ${elsewhere === "UK" ? "the UK" : "the USA"}.`}</p>
                {elsewhere && <CountrySwitch to={elsewhere} />}
              </div>
            )}
            <ul className="checklist" style={{ marginTop: 22 }}>
              {p.available && <li>In stock in {here}, ships in {SITE.readyMadeLeadDays} days with tracking</li>}
              {SITE.maxDiscount > 0 && <li>{SITE.directDiscount > 0 && `${SITE.directDiscount}% off when you order direct, `}up to {SITE.maxDiscount}% off larger baskets</li>}
              <li>Mix any designs, the discount counts all your patches together</li>
            </ul>
          </div>
        </section>

        <SeoText title={`About the ${p.name} patch`}>
          <Paragraphs text={describe(p)} />
          <p>
            Want it with your own design, or a bigger run? <Link href="/custom-request">Start a custom request</Link> (from{" "}
            {SITE.customMinQty} pieces), or read <Link href="/our-process">how our process works</Link>.
          </p>
        </SeoText>

        {related.length > 0 && (
          <section className="related" aria-labelledby="related-title">
            <h2 id="related-title" className="h3">More {cat ? cat.name.toLowerCase() : "ready-made"} patches</h2>
            <ul className="products">
              {related.map((r) => <ProductCard key={r.slug} product={r} heading="h3" />)}
            </ul>
          </section>
        )}
      </main>
      <Footer />
    </div>
  );
}
