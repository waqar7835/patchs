import type { Metadata } from "next";
import { LegalPage, Paragraphs, WhoWeAre } from "@/components/LegalPage";
import { pageMetadata } from "@/lib/seo";
import { getSite } from "@/lib/server";

export async function generateMetadata(): Promise<Metadata> {
  const SITE = await getSite();
  return pageMetadata({
    site: SITE,
    title: `Privacy policy | ${SITE.name}`,
    description: `What personal data ${SITE.name} collects, why, who we share it with (Stripe, Shippo, email and Google sign-in) and how to contact us.`,
    path: "/privacy",
  });
}

export default async function PrivacyPage() {
  const SITE = await getSite();
  return (
    <LegalPage title="Privacy policy" site={SITE}>
      <h2 className="h3">Who is responsible</h2>
      <WhoWeAre site={SITE} />

      <h2 className="h3">What we collect and why</h2>
      <ul>
        <li><strong>Email address and name</strong>, to sign you in, send your sign-in codes and order emails, and let you see your orders.</li>
        <li><strong>Delivery address</strong>, collected at payment, to ship your order and buy the shipping label.</li>
        <li><strong>Order and custom request details</strong>, including artwork files and notes you upload, to make and ship your patches.</li>
        <li><strong>Messages</strong> you send through the contact form (name, email, optional WhatsApp number, message), to reply to you.</li>
      </ul>

      <h2 className="h3">Who we share it with</h2>
      <ul>
        <li><strong>Stripe</strong> processes your payment and collects your delivery address.</li>
        <li><strong>Shippo</strong> and the carrier (Royal Mail or USPS) receive your delivery address to create the label and deliver the parcel.</li>
        <li><strong>Google</strong>, only if you choose to sign in with Google.</li>
        <li>Our email provider and hosting provider, to send emails and run the website.</li>
      </ul>
      <p>We do not sell your personal data.</p>

      <h2 className="h3">Cookies and local storage</h2>
      <p>We use only what the site needs to work: a sign-in cookie, a cookie that remembers your country, and your browser storage for the contents of your cart. We do not use advertising or tracking cookies.</p>

      <h2 className="h3">How long we keep it</h2>
      {SITE.retentionPolicy ? <Paragraphs text={SITE.retentionPolicy} /> : (
        <p>We keep your data only as long as we need it for the purposes above, and for as long as the law requires us to keep order and payment records.</p>
      )}

      <h2 className="h3">Your rights</h2>
      <p>You can ask us to see, correct or delete the personal data we hold about you, subject to what we must keep for accounting and legal reasons. Contact us using the page above.</p>
    </LegalPage>
  );
}
