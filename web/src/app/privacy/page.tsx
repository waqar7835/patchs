import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/LegalPage";
import { LEGAL } from "@/lib/legal";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Privacy policy | Patch Needle",
  description: "What personal data Patch Needle collects, why, who we share it with (Stripe, Shippo, email and Google sign-in) and how to contact us.",
  path: "/privacy",
});

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy">
      <h2 className="h3">Who is responsible</h2>
      <p>{LEGAL.legalName}, {LEGAL.address}, trading as {LEGAL.tradingName}. Questions about your data: use our <Link href="/contact">contact page</Link>.</p>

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
      <p>[Retention periods to be confirmed by {LEGAL.tradingName}.]</p>

      <h2 className="h3">Your rights</h2>
      <p>You can ask us to see, correct or delete the personal data we hold about you, subject to what we must keep for accounting and legal reasons. Contact us using the page above.</p>
    </LegalPage>
  );
}
