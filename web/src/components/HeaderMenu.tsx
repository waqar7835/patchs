"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, readCountry, useCart, writeCountry, type Country } from "@/lib/client";

export type NavKey = "home" | "ready" | "process" | "track" | "custom" | null;

const LINKS: { key: NavKey; href: string; label: string }[] = [
  { key: "home", href: "/", label: "Home" },
  { key: "ready", href: "/ready-made", label: "Ready-made" },
  { key: "process", href: "/our-process", label: "Our process" },
  { key: "track", href: "/track-order", label: "Track order" },
];

const LABEL: Record<Country, string> = { UK: "UK · GBP", US: "USA · USD" };

function useCountry(): [Country, (c: Country) => void] {
  const [country, setCountry] = useState<Country>("UK");
  useEffect(() => {
    const read = () => setCountry(readCountry() ?? "UK");
    read();
    window.addEventListener("pn-country", read);
    return () => window.removeEventListener("pn-country", read);
  }, []);
  return [
    country,
    (c) => {
      writeCountry(c);
      window.dispatchEvent(new Event("pn-country"));
    },
  ];
}

export function CountryLabel() {
  const [country] = useCountry();
  return <span>{LABEL[country]}</span>;
}

/** Everything in the header card except the logo. Below 1240px all but the cart folds behind a menu button. */
export function HeaderMenu({ active }: { active: NavKey }) {
  const router = useRouter();
  const [country, setCountry] = useCountry();
  const [open, setOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [email, setEmail] = useState<string | null>(null);
  const [admin, setAdmin] = useState(false);
  const cart = useCart();
  const box = useRef<HTMLDivElement>(null);
  const count = cart.reduce((n, i) => n + i.quantity, 0);

  useEffect(() => {
    api<{ email: string; is_admin: boolean }>("/api/v1/auth/me")
      .then((u) => { setEmail(u.email); setAdmin(u.is_admin); })
      .catch(() => setEmail(null));
  }, []);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [menuOpen]);

  const closeMenu = () => setMenuOpen(false);

  return (
    <>
      <Link href="/cart" className="iconbtn header__cart" aria-label={`Cart, ${count} items`}>
        <Icon>
          <path d="M5 8h14l1 13H4z" />
          <path d="M8.5 8V6.5a3.5 3.5 0 0 1 7 0V8" />
        </Icon>
        {count > 0 && <span className="header__count" aria-hidden="true">{count}</span>}
      </Link>
      <button
        type="button"
        className="iconbtn header__toggle"
        aria-label={menuOpen ? "Close menu" : "Open menu"}
        aria-expanded={menuOpen}
        aria-controls="header-menu"
        onClick={() => setMenuOpen(!menuOpen)}
      >
        <Icon><path d={menuOpen ? "M5 5l14 14M19 5L5 19" : "M3 7h18M3 12h18M3 17h18"} /></Icon>
      </button>
      <div id="header-menu" className={`header__menu${menuOpen ? " header__menu--open" : ""}`}>
        <nav className="nav" aria-label="Main">
          {LINKS.map((l) => (
            <Link key={l.key} href={l.href} aria-current={active === l.key ? "page" : undefined} onClick={closeMenu}>
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="menu" ref={box}>
          <button type="button" className="header__country" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(!open)}>
            {LABEL[country]} <Icon size={14}><path d="M6 9l6 6 6-6" /></Icon>
          </button>
          {open && (
            <ul className="menu__list" role="listbox" aria-label="Choose your country">
              {(["UK", "US"] as Country[]).map((c) => (
                <li key={c} role="option" aria-selected={c === country}>
                  <button
                    type="button"
                    onClick={() => {
                      setCountry(c);
                      setOpen(false);
                      router.refresh();
                    }}
                  >
                    {LABEL[c]}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        {admin && <Link href="/admin" className="header__admin" onClick={closeMenu}>Back office</Link>}
        <Link href={email ? "/account" : "/sign-in"} className="iconbtn header__account" onClick={closeMenu}>
          <Icon>
            <circle cx="12" cy="8" r="4" />
            <path d="M4 21c1-4.5 4-6.5 8-6.5s7 2 8 6.5" />
          </Icon>
          <span>{email ? "My account" : "Sign in"}</span>
        </Link>
        <Link href="/custom-request" className="header__cta" aria-current={active === "custom" ? "page" : undefined} onClick={closeMenu}>
          Start custom request
        </Link>
      </div>
    </>
  );
}

function Icon({ size = 22, children }: { size?: number; children: React.ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}
