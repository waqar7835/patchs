import type { Metadata } from "next";
import Link from "next/link";
import { Footer, Header, TopBar } from "@/components/Chrome";

export const metadata: Metadata = { title: "Page not found", robots: { index: false } };

export default function NotFound() {
  return (
    <div className="page">
      <TopBar />
      <Header />
      <main id="main" className="narrow">
        <h1 className="pagehead__title pagehead__title--sm">We could not find that page</h1>
        <p className="pagehead__lead">It may have moved, or the patch is no longer sold.</p>
        <div className="actions">
          <Link href="/ready-made" className="btn btn--primary">Shop ready-made patches</Link>
          <Link href="/" className="btn btn--outline">Go home</Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
