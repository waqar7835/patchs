import type { Metadata } from "next";
import Link from "next/link";
import { Footer, Header, TopBar } from "@/components/Chrome";
import { Hero, HowItWorks, OwnDesign, ReadyToShip, Tiers } from "@/components/Home";
import { JsonLd } from "@/components/JsonLd";
import { SeoText } from "@/components/SeoText";
import { getCountry, getProducts } from "@/lib/server";
import { ORGANIZATION_JSONLD, WEBSITE_JSONLD, pageMetadata } from "@/lib/seo";
import { SITE } from "@/lib/site";

export const metadata: Metadata = pageMetadata({
  title: "Custom embroidered and DTF patches from 100 pieces | Patch Needle",
  description: `Custom embroidered and DTF patches from ${SITE.customMinQty} pieces in ${SITE.customLeadDays} days, plus ready-made patches from 1 piece with ${SITE.directDiscount}% off when you order direct. UK and USA.`,
  path: "/",
});

export default async function HomePage() {
  const { country } = await getCountry();
  const products = await getProducts(country);
  return (
    <div className="page">
      <JsonLd data={ORGANIZATION_JSONLD} />
      <JsonLd data={WEBSITE_JSONLD} />
      <TopBar />
      <Header active="home" />
      <main id="main">
        <Hero />
        <ReadyToShip products={products} />
        <Tiers />
        <HowItWorks />
        <OwnDesign />
        <SeoText title="Custom embroidered and DTF patches for teams, brands and events">
          <p>
            Patch Needle makes custom embroidered patches and DTF (direct to film) patches from your own artwork.
            Custom orders start at {SITE.customMinQty} pieces per design and take {SITE.customLeadDays} days to produce. You send
            your artwork, approve a clear quote, pay a {SITE.depositPercent}% deposit, and pay the balance before your
            patches ship.
          </p>
          <p>
            Need a patch today? Our <Link href="/ready-made">ready-made patches</Link> ship in {SITE.readyMadeLeadDays} days
            from stock held in the UK and the USA, from just one piece. Order direct and you save {SITE.directDiscount}%,
            and the discount grows to 50% as your basket grows, across any mix of designs.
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
