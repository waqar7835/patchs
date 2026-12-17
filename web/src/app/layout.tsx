import type { Metadata, Viewport } from "next";
// Self-hosted variable fonts (no calls to Google at build or run time).
import "@fontsource-variable/fraunces";
import "@fontsource-variable/dm-sans";
import "./globals.css";
import { CountryGate } from "@/components/CountryGate";
import { BASE_URL } from "@/lib/seo";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  metadataBase: new URL(BASE_URL),
  title: { default: "Patch Needle | Embroidered and DTF patches", template: "%s" },
  description:
    "Custom embroidered and DTF patches from 100 pieces, and ready-made patches from 1 piece. UK and USA.",
  applicationName: SITE.name,
  // icon.png, apple-icon.png and favicon.ico in this folder are generated from the logo emblem.
};

export const viewport: Viewport = { themeColor: "#1b2b47" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a href="#main" className="skip-link">Skip to content</a>
        {children}
        <CountryGate />
      </body>
    </html>
  );
}
