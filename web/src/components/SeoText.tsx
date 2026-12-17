import type { ReactNode } from "react";

/** Readable on-page copy for search engines and customers. */
export function SeoText({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="seo" aria-label={title}>
      <h2 className="seo__title">{title}</h2>
      <div className="seo__body">{children}</div>
    </section>
  );
}
