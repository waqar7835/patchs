import type { Metadata } from "next";
import { SeoText } from "@/components/SeoText";
import { pageMetadata } from "@/lib/seo";
import Image from "next/image";
import Link from "next/link";
import { Footer, Header, TopBar } from "@/components/Chrome";
import { RequestForm } from "@/components/RequestForm";
import { getSite } from "@/lib/server";

export async function generateMetadata(): Promise<Metadata> {
  const SITE = await getSite();
  return pageMetadata({
    site: SITE,
    title: `Custom patch request: embroidered or DTF from ${SITE.customMinQty} pieces | ${SITE.name}`,
    description: `Send your artwork for a free quote on custom embroidered or DTF patches. From ${SITE.customMinQty} pieces, ready in ${SITE.customLeadDays} days, ${SITE.depositPercent}% deposit after you approve.`,
    path: "/custom-request",
  });
}

function Check() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="#3E6B4A" strokeWidth="2" aria-hidden="true">
      <path d="M2 8.5l4 4 8-9" />
    </svg>
  );
}

export default async function CustomRequestPage() {
  const SITE = await getSite();
  return (
    <div className="page">
      <TopBar />
      <Header active="custom" />
      <main id="main" className="request">
        <div className="request__left">
          <h1 className="request__title">Tell us what you&apos;d like us to make</h1>
          <p className="request__lead">Takes about three minutes • Nothing paid until your quote is approved</p>
          <div className="photo-frame">
            <Image src="/images/workshop.jpg" alt="Embroidery workshop with patches on a table" width={562} height={394} priority />
          </div>
          <ul className="checklist">
            <li><Check />Minimum {SITE.customMinQty} pieces per custom order</li>
            <li><Check />Ready in {SITE.customLeadDays} days</li>
            <li><Check />{SITE.depositPercent}% deposit after you approve your quote</li>
            <li><Check />Balance paid before shipping (with photo proof and tracking)</li>
          </ul>
        </div>
        <RequestForm minQty={SITE.customMinQty} />
      </main>
      <SeoText title="Custom embroidered and DTF patches made from your artwork">
        <p>
          Tell us what you would like us to make. Upload your logo or design, choose embroidered or DTF, give us a size,
          colour count and quantity (minimum {SITE.customMinQty}), and we reply with a quote. Nothing is charged until you
          approve it.
        </p>
        <p>
          After you approve, a {SITE.depositPercent}% deposit starts production, which takes {SITE.customLeadDays} days.
          The balance is paid before your patches ship with tracking. See <Link href="/our-process">our process</Link> for every
          step, or <Link href="/ready-made">shop ready-made patches</Link> if you need fewer than {SITE.customMinQty}.
        </p>
      </SeoText>
      <Footer />
    </div>
  );
}
