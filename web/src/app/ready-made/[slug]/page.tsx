import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AddToCart } from "@/components/AddToCart";
import { Footer, Header, TopBar } from "@/components/Chrome";
import { JsonLd } from "@/components/JsonLd";
import { SeoText } from "@/components/SeoText";
import { getCategories, getCountry, getProduct, getProducts } from "@/lib/server";
import { BASE_URL, pageMetadata } from "@/lib/seo";
import { SITE, formatPrice, typeLabel } from "@/lib/site";

type Props = { params: Promise<{ slug: string }> };

const TYPE_TEXT: Record<string, string> = {
  embroidered: "stitched in thread for a classic, textured finish",
  dtf: "printed with direct to film (DTF) transfer for sharp detail and full colour",
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const { country } = await getCountry();
  const p = (await getProduct(country, slug)) ?? (await getProduct("UK", slug)) ?? (await getProduct("US", slug));
  if (!p) return { title: "Patch not found | Patch Needle", robots: { index: false } };
  return pageMetadata({
    title: `${p.name} ${typeLabel(p.type).toLowerCase()} patch | Patch Needle`,
    description: `${p.name} ready-made ${typeLabel(p.type).toLowerCase()} patch, ${TYPE_TEXT[p.type] ?? "ready to ship"}. From 1 piece, ${SITE.directDiscount}% off when you order direct, ships in ${SITE.readyMadeLeadDays} days.`,
    path: `/ready-made/${p.slug}`,
    image: p.image,
  });
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const { country } = await getCountry();
  const p = await getProduct(country, slug);
  if (!p) notFound();

  const [categories, siblings] = await Promise.all([getCategories(country), getProducts(country, p.category ?? undefined)]);
  const cat = categories.find((c) => c.slug === p.category);
  const related = siblings.filter((s) => s.slug !== p.slug).slice(0, 4);

  const jsonld = [
    {
      "@context": "https://schema.org",
      "@type": "Product",
      name: p.name,
      image: `${BASE_URL}${p.image}`,
      description: `${p.name} ${typeLabel(p.type).toLowerCase()} patch, ${TYPE_TEXT[p.type] ?? "ready to ship"}.`,
      brand: { "@type": "Brand", name: SITE.name },
      ...(p.price !== null && {
        offers: {
          "@type": "Offer",
          url: `${BASE_URL}/ready-made/${p.slug}`,
          priceCurrency: p.currency,
          price: (p.price / 100).toFixed(2),
          availability: "https://schema.org/InStock",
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
            <Image src={p.image} alt={`${p.name} patch`} width={420} height={480} priority />
          </div>
          <div>
            <span className="tag">{typeLabel(p.type)}</span>
            <h1 className="pagehead__title" style={{ marginTop: 12 }}>{p.name}</h1>
            <p className="pdp__price">{formatPrice(p.price, p.currency)} <small>each, taxes included</small></p>
            <AddToCart product={p} />
            <ul className="checklist" style={{ marginTop: 22 }}>
              <li>In stock in the {country === "UK" ? "UK" : "USA"}, ships in {SITE.readyMadeLeadDays} days</li>
              <li>{SITE.directDiscount}% off when you order direct, up to 50% off larger baskets</li>
              <li>Mix any designs, the discount counts all your patches together</li>
            </ul>
          </div>
        </section>

        <SeoText title={`About the ${p.name} patch`}>
          <p>
            The {p.name} is a ready-made {typeLabel(p.type).toLowerCase()} patch, {TYPE_TEXT[p.type] ?? "ready to ship"}.
            It is in stock now and ships in {SITE.readyMadeLeadDays} days with tracking.
          </p>
          <p>
            Want it with your own design, or a bigger run? <Link href="/custom-request">Start a custom request</Link> (from{" "}
            {SITE.customMinQty} pieces), or read <Link href="/our-process">how our process works</Link>.
          </p>
        </SeoText>

        {related.length > 0 && (
          <section className="related" aria-labelledby="related-title">
            <h2 id="related-title" className="h3">More {cat ? cat.name.toLowerCase() : "ready-made"} patches</h2>
            <ul className="products">
              {related.map((r) => (
                <li key={r.slug} className="product">
                  <Link href={`/ready-made/${r.slug}`} className="product__inner product__link">
                    <Image className="product__img" src={r.image} alt={`${r.name} patch`} width={140} height={160} />
                    <span className="tag">{typeLabel(r.type)}</span>
                    <span className="product__name">{r.name}</span>
                    <span className="product__price">{formatPrice(r.price, r.currency)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
      <Footer />
    </div>
  );
}
