import type { Metadata } from "next";
import Link from "next/link";
import { Footer, Header, TopBar } from "@/components/Chrome";
import { Hero, HowItWorks, OwnDesign, ReadyToShip, Tiers } from "@/components/Home";
import { JsonLd } from "@/components/JsonLd";
import { SeoText } from "@/components/SeoText";
import { getCountry, getProducts, getSite } from "@/lib/server";
import { organizationJsonLd, pageMetadata, websiteJsonLd } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const SITE = await getSite();
  return pageMetadata({
    site: SITE,
    title: `Custom embroidered and DTF patches from ${SITE.customMinQty} pieces | ${SITE.name}`,
    description: `Custom embroidered and DTF patches from ${SITE.customMinQty} pieces in ${SITE.customLeadDays} days, plus ready-made patches from 1 piece with ${SITE.directDiscount}% off when you order direct. UK and USA.`,
    path: "/",
  });
}

export default async function HomePage() {
  const SITE = await getSite();
  const { country } = await getCountry();
  const featured = await getProducts(country, { featured: true });
  // Nothing promoted yet: show the newest patches, so the home page is never empty.
  const products = featured.length ? featured : (await getProducts(country)).slice(0, 8);
  return (
    <div className="page">
      <JsonLd data={organizationJsonLd(SITE)} />
      <JsonLd data={websiteJsonLd(SITE)} />
      <TopBar />
      <Header active="home" />
      <main id="main">
        <Hero site={SITE} />
        {products.length > 0 && <ReadyToShip site={SITE} products={products} />}
        <Tiers site={SITE} />
        <HowItWorks site={SITE} />
        <OwnDesign site={SITE} />
        <SeoText title="Custom embroidered and DTF patches for teams, brands and events">
          <p>
            {SITE.name} makes custom embroidered patches and DTF (direct to film) patches from your own artwork.
            Custom orders start at {SITE.customMinQty} pieces per design and take {SITE.customLeadDays} days to produce. You send
            your artwork, approve a clear quote, pay a {SITE.depositPercent}% deposit, and pay the balance before your
            patches ship.
          </p>
          <p>
            Need a patch today? Our <Link href="/ready-made">ready-made patches</Link> ship in {SITE.readyMadeLeadDays} days
            from stock held in the UK and the USA, from just one piece. Order direct and you save {SITE.directDiscount}%,
            and the discount grows to {SITE.maxDiscount}% as your basket grows, across any mix of designs.
          </p>
          <p>
            Not sure which type suits your design? Embroidered patches give a classic, textured stitched finish, while
            DTF patches reproduce fine detail and full colour artwork. See <Link href="/our-process">how it works</Link> or{" "}
            <Link href="/custom-request">start a custom request</Link>.
          </p>
        </SeoText>
      </main>
      <Footer />
    </div>
  );
}
