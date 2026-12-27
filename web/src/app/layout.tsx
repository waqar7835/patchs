import type { Metadata, Viewport } from "next";
// Self-hosted variable fonts (no calls to Google at build or run time).
import "@fontsource-variable/fraunces";
import "@fontsource-variable/dm-sans";
import "./globals.css";
import { CountryGate } from "@/components/CountryGate";
import { BASE_URL } from "@/lib/seo";
import { getSite } from "@/lib/server";
import { DEFAULT_ICON } from "@/lib/site";

export async function generateMetadata(): Promise<Metadata> {
  const site = await getSite();
  return {
    metadataBase: new URL(BASE_URL),
    title: { default: `${site.name} | Embroidered and DTF patches`, template: "%s" },
    description: `Custom embroidered and DTF patches from ${site.customMinQty} pieces, and ready-made patches from 1 piece. UK and USA.`,
    applicationName: site.name,
    // The icon uploaded in the back office, or the built-in one made from the logo emblem.
    icons: site.icon
      ? { icon: site.icon, apple: site.icon }
      : { icon: ["/favicon.ico?v=2", DEFAULT_ICON], apple: "/images/apple-icon.png?v=2" },
  };
}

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
