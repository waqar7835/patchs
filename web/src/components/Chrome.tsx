import Image from "next/image";
import Link from "next/link";
import { SITE } from "@/lib/site";
import { CountryLabel, HeaderTools } from "./HeaderTools";

export type NavKey = "home" | "ready" | "process" | "track" | "custom" | null;

export function TopBar() {
  return (
    <div className="topbar">
      <span>Order direct and save {SITE.directDiscount}% on every ready-made patch</span>
      <span>Ready-made ships in {SITE.readyMadeLeadDays} days · Custom in {SITE.customLeadDays} days</span>
    </div>
  );
}

export function Header({ active = null }: { active?: NavKey }) {
  const link = (key: NavKey, href: string, label: string) => (
    <Link
      href={href}
      className={active === key ? "nav__link--active" : undefined}
      aria-current={active === key ? "page" : undefined}
    >
      {label}
    </Link>
  );
  return (
    <header className="header">
      <Link href="/" className="header__logo" aria-label="Patch Needle home">
        <Image src="/images/logo.png" alt="Patch Needle, ready-made and custom patches" width={190} height={82} priority />
      </Link>
      <div className="header__right">
        <HeaderTools />
        <nav className="nav" aria-label="Main">
          {link("home", "/", "Home")}
          {link("ready", "/ready-made", "Ready-made")}
          {link("process", "/our-process", "Our process")}
          {link("track", "/track-order", "Track order")}
          <Link href="/custom-request" className="nav__cta" aria-current={active === "custom" ? "page" : undefined}>
            Start custom request
          </Link>
        </nav>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="footer">
      <span>© {SITE.name} · {SITE.domain}</span>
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
    </footer>
  );
}
