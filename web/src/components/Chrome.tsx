import Image from "next/image";
import Link from "next/link";
import { SITE } from "@/lib/site";

export function TopBar({ variant }: { variant: "home" | "request" }) {
  if (variant === "request") {
    return (
      <div className="topbar topbar--center">
        Order direct and save {SITE.directDiscount}% on every ready-made patch • Custom patches from {SITE.customMinQty} pieces
      </div>
    );
  }
  return (
    <div className="topbar">
      <span>Order direct and save {SITE.directDiscount}% on every ready-made patch</span>
      <span>Ready-made ships in {SITE.readyMadeLeadDays} days · Custom in {SITE.customLeadDays} days</span>
    </div>
  );
}

function UkFlag() {
  return (
    <svg width="22" height="15" viewBox="0 0 60 40" aria-hidden="true">
      <rect width="60" height="40" fill="#1F3F8F" />
      <path d="M0 0L60 40M60 0L0 40" stroke="#fff" strokeWidth="8" />
      <path d="M0 0L60 40M60 0L0 40" stroke="#C8102E" strokeWidth="3" />
      <path d="M30 0V40M0 20H60" stroke="#fff" strokeWidth="12" />
      <path d="M30 0V40M0 20H60" stroke="#C8102E" strokeWidth="7" />
    </svg>
  );
}

function CartIcon() {
  return (
    <svg width="14" height="16" viewBox="0 0 14 16" fill="none" stroke="#1B2B47" strokeWidth="1.5" aria-hidden="true">
      <path d="M2 5h10l1 10H1zM4.5 5V3.5a2.5 2.5 0 0 1 5 0V5" />
    </svg>
  );
}

export function Header({ variant }: { variant: "home" | "request" }) {
  const logo = (
    <Link href="/" className="header__logo" aria-label="Patch Needle home">
      <Image src="/images/logo.png" alt="Patch Needle, ready-made and custom patches" width={190} height={82} priority />
    </Link>
  );

  if (variant === "request") {
    return (
      <header className="header header--request">
        {logo}
        <nav className="nav" aria-label="Main">
          <Link href="/custom-request" className="nav__link--active" aria-current="page">Custom patches</Link>
          <Link href="/#ready-made">Ready-made</Link>
          <Link href="/#process">Our process</Link>
          <Link href="/#pricing">Pricing</Link>
          <Link href="#">Track order</Link>
          <Link href="/custom-request" className="nav__cta nav__cta--outline">Start custom request</Link>
        </nav>
      </header>
    );
  }

  return (
    <header className="header">
      {logo}
      <div className="header__right">
        <div className="header__tools">
          <span className="pill"><UkFlag />UK · GBP <span aria-hidden="true" style={{ fontSize: 11 }}>⌄</span></span>
          <Link href="#" style={{ fontSize: 15, fontWeight: 500 }}>Sign in</Link>
          <Link href="#" className="pill"><CartIcon />Cart (0)</Link>
        </div>
        <nav className="nav" aria-label="Main">
          <Link href="/custom-request">Custom patches</Link>
          <Link href="/#ready-made">Ready-made</Link>
          <Link href="/#process">Our process</Link>
          <Link href="/#pricing">Pricing</Link>
          <Link href="#">Track order</Link>
          <Link href="/custom-request" className="nav__cta">Start custom request</Link>
        </nav>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="footer">
      <span>© {SITE.name} · {SITE.domain}</span>
      <span className="footer__links">
        <Link href="#">Track order</Link>
        <Link href="#">FAQ</Link>
        <Link href="#">Contact</Link>
        <Link href="#">Terms</Link>
        <Link href="#">Privacy</Link>
      </span>
      <span>UK · GBP</span>
    </footer>
  );
}
