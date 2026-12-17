import type { Metadata } from "next";
import Image from "next/image";
import { Footer, Header, TopBar } from "@/components/Chrome";
import { RequestForm } from "@/components/RequestForm";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Custom patch request | Patch Needle",
  description: `Tell us what you'd like us to make. Custom embroidered or DTF patches from ${SITE.customMinQty} pieces.`,
};

function Check() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="#3E6B4A" strokeWidth="2" aria-hidden="true">
      <path d="M2 8.5l4 4 8-9" />
    </svg>
  );
}

export default function CustomRequestPage() {
  return (
    <div className="page">
      <TopBar variant="request" />
      <Header variant="request" />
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
        <RequestForm />
      </main>
      <Footer />
    </div>
  );
}
