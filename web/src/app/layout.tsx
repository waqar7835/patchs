import type { Metadata } from "next";
// Self-hosted variable fonts (no calls to Google at build or run time).
import "@fontsource-variable/fraunces";
import "@fontsource-variable/dm-sans";
import "./globals.css";

export const metadata: Metadata = {
  title: "Patch Needle | Embroidered and DTF patches",
  description:
    "Ready-made patches from 1 piece with 10% off when you order direct, and custom embroidered or DTF patches from 100 pieces.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a href="#main" className="skip-link">Skip to content</a>
        {children}
      </body>
    </html>
  );
}
