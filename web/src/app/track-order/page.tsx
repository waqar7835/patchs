import type { Metadata } from "next";
import Link from "next/link";
import { Footer, Header, TopBar } from "@/components/Chrome";
import { Overview } from "@/components/Overview";
import { SeoText } from "@/components/SeoText";
import { pageMetadata } from "@/lib/seo";
import { getSite } from "@/lib/server";

export async function generateMetadata(): Promise<Metadata> {
  const SITE = await getSite();
  return pageMetadata({
    site: SITE,
    title: `Track your order | ${SITE.name}`,
    description: `Sign in to track your ${SITE.name} ready-made orders and custom patch requests, see quotes, payments and tracking numbers.`,
    path: "/track-order",
  });
}

export default async function TrackOrderPage() {
  const SITE = await getSite();
  return (
    <div className="page">
      <TopBar />
      <Header active="track" />
      <main id="main" className="narrow narrow--wide">
        <h1 className="pagehead__title pagehead__title--sm">Track your order</h1>
        <p className="pagehead__lead" style={{ marginBottom: 26 }}>
          Sign in with the email you ordered with to see where your patches are.
        </p>
        <Overview />
        <SeoText title="Order tracking">
          <p>
            Ready-made orders ship in {SITE.readyMadeLeadDays} days with a tracking number from Royal Mail (UK) or USPS (USA).
            Custom orders take {SITE.customLeadDays} days to produce; you can follow every step, from quote to shipping, here.
          </p>
          <p>
            Not ordered yet? <Link href="/ready-made">Shop ready-made patches</Link> or{" "}
            <Link href="/custom-request">start a custom request</Link>.
          </p>
        </SeoText>
      </main>
      <Footer />
    </div>
  );
}
