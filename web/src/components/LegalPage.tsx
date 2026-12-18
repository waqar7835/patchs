import type { ReactNode } from "react";
import { Footer, Header, TopBar } from "@/components/Chrome";
import { LEGAL } from "@/lib/legal";

export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="page">
      <TopBar />
      <Header />
      <main id="main" className="narrow narrow--wide legal">
        <h1 className="pagehead__title pagehead__title--sm">{title}</h1>
        <p className="legal__meta">Last updated {LEGAL.updated}</p>
        {children}
      </main>
      <Footer />
    </div>
  );
}
