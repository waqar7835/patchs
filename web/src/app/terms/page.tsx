import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/LegalPage";
import { LEGAL } from "@/lib/legal";
import { pageMetadata } from "@/lib/seo";
import { SITE } from "@/lib/site";

export const metadata: Metadata = pageMetadata({
  title: "Terms and conditions | Patch Needle",
  description: "The terms for ordering ready-made and custom patches from Patch Needle: prices, payment, production, shipping and contact.",
  path: "/terms",
});

export default function TermsPage() {
  return (
    <LegalPage title="Terms and conditions">
      <h2 className="h3">Who we are</h2>
      <p>{LEGAL.tradingName} ({SITE.domain}) is operated by {LEGAL.legalName}, {LEGAL.address}. You can reach us through our <Link href="/contact">contact page</Link>.</p>

      <h2 className="h3">Prices and payment</h2>
      <p>All prices include taxes and are shown in pounds (UK) or US dollars (USA), depending on the country you choose. Payments are taken securely by Stripe; we never see or store your card details.</p>

      <h2 className="h3">Ready-made patches</h2>
      <p>Ready-made patches can be ordered from 1 piece and are paid in full at checkout. We aim to ship within {SITE.readyMadeLeadDays} days. A volume discount applies across the whole basket and is shown before you pay. Stock is held separately in the UK and the USA, so availability depends on the country you choose.</p>

      <h2 className="h3">Custom patches</h2>
      <p>Custom orders start at {SITE.customMinQty} pieces per design. After you send a request we reply with a quote. Nothing is charged until you approve it. A {SITE.depositPercent}% deposit then starts production, which takes about {SITE.customLeadDays} days. The balance is due when your patches are finished, and we ship once it is paid. You are responsible for having the right to use the artwork you upload.</p>

      <h2 className="h3">Shipping</h2>
      <p>We ship with Royal Mail in the UK and USPS in the USA, with tracking. Delivery times after dispatch depend on the carrier. The shipping cost is shown at checkout.</p>

      <h2 className="h3">Returns, cancellations and faults</h2>
      <p>[Returns and cancellation policy to be confirmed by {LEGAL.tradingName}. Custom, made-to-order items are often treated differently from ready-made items, so please check what applies to you.]</p>

      <h2 className="h3">Changes</h2>
      <p>We may update these terms. The version on this page when you order is the one that applies to your order.</p>
    </LegalPage>
  );
}
