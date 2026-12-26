import type { Metadata } from "next";
import Link from "next/link";
import { Footer, Header, TopBar } from "@/components/Chrome";
import { ContactForm } from "@/components/ContactForm";
import { JsonLd } from "@/components/JsonLd";
import { SeoText } from "@/components/SeoText";
import { BASE_URL, pageMetadata } from "@/lib/seo";
import { getSite } from "@/lib/server";

export async function generateMetadata(): Promise<Metadata> {
  const SITE = await getSite();
  return pageMetadata({
    site: SITE,
    title: `Contact ${SITE.name} | Questions about custom and ready-made patches`,
    description: `Questions about custom embroidered or DTF patches, ready-made orders or shipping? Send us a message by email or WhatsApp and we will reply.`,
    path: "/contact",
  });
}

export default async function ContactPage() {
  const SITE = await getSite();
  return (
    <div className="page">
      <JsonLd data={{ "@context": "https://schema.org", "@type": "ContactPage", name: `Contact ${SITE.name}`, url: `${BASE_URL}/contact` }} />
      <TopBar />
      <Header />
      <main id="main">
        <div className="request">
          <div className="request__left">
            <h1 className="request__title">Contact us</h1>
            <p className="request__lead">
              Any question about custom patches, an order, sizes, colours or shipping? Send us a message and we will
              get back to you.
            </p>
            <ul className="checklist">
              <li>Questions before you order are always welcome</li>
              <li>Add your WhatsApp number if you prefer a reply there</li>
              {SITE.email && <li>Email: <a href={`mailto:${SITE.email}`}>{SITE.email}</a></li>}
              {SITE.phone && <li>Phone: <a href={`tel:${SITE.phone.replace(/[^+\d]/g, "")}`}>{SITE.phone}</a></li>}
              {SITE.whatsapp && <li>WhatsApp: <a href={`https://wa.me/${SITE.whatsapp.replace(/\D/g, "")}`} rel="noopener noreferrer" target="_blank">{SITE.whatsapp}</a></li>}
              <li>Ready to go? <Link href="/custom-request">Start a custom request</Link></li>
            </ul>
          </div>
          <ContactForm />
        </div>
        <SeoText title="Questions about patches, orders and shipping">
          <p>
            Our team can help you choose between embroidered and DTF patches, check whether your artwork will work, and
            explain pricing. Custom orders start at {SITE.customMinQty} pieces and take {SITE.customLeadDays} days; ready-made
            patches ship in {SITE.readyMadeLeadDays} days. You can also read <Link href="/our-process">how our process works</Link>.
          </p>
          <p>Already ordered? <Link href="/track-order">Track your order</Link> from your account.</p>
        </SeoText>
      </main>
      <Footer />
    </div>
  );
}
