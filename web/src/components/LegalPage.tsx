import type { ReactNode } from "react";
import Link from "next/link";
import { Footer, Header, TopBar } from "@/components/Chrome";
import type { Site } from "@/lib/site";

const DEFAULT_UPDATED = "2026-12-18";

export function LegalPage({ title, site, children }: { title: string; site: Site; children: ReactNode }) {
  const updated = new Date(site.legalUpdated ?? DEFAULT_UPDATED).toLocaleDateString("en-GB", {
    day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
  });
  return (
    <div className="page">
      <TopBar />
      <Header />
      <main id="main" className="narrow narrow--wide legal">
        <h1 className="pagehead__title pagehead__title--sm">{title}</h1>
        <p className="legal__meta">Last updated {updated}</p>
        {children}
      </main>
      <Footer />
    </div>
  );
}

/** Text typed in the back office: an empty line starts a new paragraph. */
export function Paragraphs({ text }: { text: string }) {
  return <>{text.split(/\n\s*\n/).map((p, i) => <p key={i} style={{ whiteSpace: "pre-line" }}>{p.trim()}</p>)}</>;
}

/** "Patch Needle (patchneedle.com) is run by ..." using only what has been filled in. */
export function WhoWeAre({ site }: { site: Site }) {
  const owner = [
    site.legalName,
    site.address.replace(/\s*\n\s*/g, ", "),
    site.companyNumber && `company number ${site.companyNumber}`,
    site.vatNumber && `VAT number ${site.vatNumber}`,
  ].filter(Boolean).join(", ");
  return (
    <p>
      {site.name} ({site.domain}){owner && <> is operated by {owner}</>}. You can reach us{" "}
      {site.email && <>at <a href={`mailto:${site.email}`}>{site.email}</a> or </>}
      through our <Link href="/contact">contact page</Link>.
    </p>
  );
}
