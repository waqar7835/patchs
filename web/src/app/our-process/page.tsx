import type { Metadata } from "next";
import Link from "next/link";
import { Footer, Header, TopBar } from "@/components/Chrome";
import { JsonLd } from "@/components/JsonLd";
import { SeoText } from "@/components/SeoText";
import { pageMetadata } from "@/lib/seo";
import { getSite } from "@/lib/server";
import type { Site } from "@/lib/site";

export async function generateMetadata(): Promise<Metadata> {
  const SITE = await getSite();
  return pageMetadata({
    site: SITE,
    title: `Our process: how custom patches are made | ${SITE.name}`,
    description: `How ${SITE.name} works: send artwork, approve a quote, pay a ${SITE.depositPercent}% deposit, production in ${SITE.customLeadDays} days, then pay the balance before shipping. Embroidered and DTF patches.`,
    path: "/our-process",
  });
}

const steps = (SITE: Site) => [
  ["Send your artwork", "Upload a logo, sketch or design (PNG, JPG, SVG, AI or PDF) and tell us the size, colours and quantity. It takes about three minutes and nothing is charged."],
  ["Approve your quote", "We reply with a clear price and a preview of your patch. Take your time: you only pay once you approve."],
  ["Pay the deposit", `A ${SITE.depositPercent}% deposit starts production. All prices include taxes.`],
  ["We make your patches", `Production takes ${SITE.customLeadDays} days. Custom orders start at ${SITE.customMinQty} pieces per design.`],
  ["Pay the balance, then we ship", "When your patches are finished we ask for the balance. Once it is paid we post them with tracked delivery and send you the tracking number."],
] as const;

const faqs = (SITE: Site) => [
  ["What is the minimum order for custom patches?", `Custom patches start at ${SITE.customMinQty} pieces per design. For smaller quantities, browse our ready-made patches, which you can order from 1 piece.`],
  ["How long do custom patches take?", `Production takes ${SITE.customLeadDays} days after your quote is approved and the deposit is paid. Ready-made patches ship in ${SITE.readyMadeLeadDays} days.`],
  ["What is the difference between embroidered and DTF patches?", "Embroidered patches are stitched with thread for a classic, textured finish. DTF (direct to film) patches are printed, so they suit fine detail and many colours."],
  ["When do I pay?", `Ready-made orders are paid at checkout. Custom orders are paid in two parts: a ${SITE.depositPercent}% deposit after you approve the quote, and the balance before shipping.`],
  ["Do you ship to the UK and the USA?", "Yes. We hold stock in both countries and ship with Royal Mail in the UK and USPS in the USA, with tracking."],
  ["Which file formats can I upload?", "PNG, JPG, SVG, AI or PDF, up to 25 MB."],
] as const;

export default async function OurProcessPage() {
  const SITE = await getSite();
  const STEPS = steps(SITE);
  const FAQ = faqs(SITE);
  const faq = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQ.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
  };
  return (
    <div className="page">
      <JsonLd data={faq} />
      <TopBar />
      <Header active="process" />
      <main id="main">
        <section className="pagehead">
          <h1 className="pagehead__title">Our process</h1>
          <p className="pagehead__lead">
            {SITE.name} makes embroidered and DTF patches for teams, brands, events and makers. Here is how an order
            works, from your first sketch to tracked delivery.
          </p>
        </section>

        <ol className="process">
          {STEPS.map(([title, text], i) => (
            <li key={title} className="process__step">
              <span className="process__num">{String(i + 1).padStart(2, "0")}</span>
              <div>
                <h2 className="process__title">{title}</h2>
                <p>{text}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="process__cta">
          <Link href="/custom-request" className="btn btn--primary">Start a custom request</Link>
          <Link href="/ready-made" className="btn btn--outline">Shop ready-made</Link>
        </div>

        <SeoText title={`About ${SITE.name}`}>
          <p>
            We focus on two things: custom patches made from your artwork, and ready-made patches you can order today.
            We keep stock in the UK and the USA so ready-made orders reach you quickly and shipping stays simple.
          </p>
          <p>
            We aim to keep every step clear: a quote before you pay anything, a deposit only after you approve it, and
            tracking on every parcel. You can follow your orders and requests any time from your account.
          </p>
        </SeoText>

        <section className="faq" aria-labelledby="faq-title">
          <h2 id="faq-title" className="seo__title">Frequently asked questions</h2>
          {FAQ.map(([q, a]) => (
            <details key={q} className="faq__item">
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </section>
      </main>
      <Footer />
    </div>
  );
}
