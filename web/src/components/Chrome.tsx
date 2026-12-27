import Link from "next/link";
import { getSite } from "@/lib/server";
import { CountryLabel, HeaderMenu, type NavKey } from "./HeaderMenu";
import { Pic } from "./Pic";

export async function Header({ active = null }: { active?: NavKey }) {
  const site = await getSite();
  return (
    <header className="header">
      <div className="header__card">
        <Link href="/" className="header__logo" aria-label={`${site.name} home`}>
          <Pic src={site.logo} alt={site.name} width={190} height={82} priority />
        </Link>
        <HeaderMenu active={active} />
      </div>
      <p className="header__promise">
        <span>{site.directDiscount > 0 ? `Order direct and save ${site.directDiscount}% on every ready-made patch` : "Order direct from the maker"}</span>
        <span>Ready-made ships in {site.readyMadeLeadDays} days · Custom in {site.customLeadDays} days</span>
      </p>
    </header>
  );
}

export async function Footer() {
  const site = await getSite();
  const details = [
    site.legalName,
    site.address.replace(/\s*\n\s*/g, ", "),
    site.companyNumber && `Company no. ${site.companyNumber}`,
    site.vatNumber && `VAT ${site.vatNumber}`,
  ].filter(Boolean);
  return (
    <footer className="footer">
      <span>© {site.name} · {site.domain}</span>
      <nav className="footer__links" aria-label="Footer">
        <Link href="/ready-made">Ready-made</Link>
        <Link href="/our-process">Our process</Link>
        <Link href="/track-order">Track order</Link>
        <Link href="/custom-request">Custom request</Link>
        <Link href="/contact">Contact</Link>
        <Link href="/terms">Terms</Link>
        <Link href="/privacy">Privacy</Link>
      </nav>
      <CountryLabel />
      {(details.length > 0 || site.email || site.phone) && (
        <address className="footer__legal">
          {details.join(" · ")}
          {site.email && <> · <a href={`mailto:${site.email}`}>{site.email}</a></>}
          {site.phone && <> · <a href={`tel:${site.phone.replace(/[^+\d]/g, "")}`}>{site.phone}</a></>}
        </address>
      )}
    </footer>
  );
}
