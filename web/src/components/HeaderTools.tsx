"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, readCountry, useCart, writeCountry, type Country } from "@/lib/client";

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

export function HeaderTools() {
  const router = useRouter();
  const [country, setCountry] = useCountry();
  const [open, setOpen] = useState(false);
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

  return (
    <div className="header__tools">
      <div className="menu" ref={box}>
        <button type="button" className="pill" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(!open)}>
          {LABEL[country]} <span aria-hidden="true" style={{ fontSize: 11 }}>⌄</span>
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
      {admin && <Link href="/admin" style={{ fontSize: 15, fontWeight: 600 }}>Back office</Link>}
      <Link href={email ? "/account" : "/sign-in"} style={{ fontSize: 15, fontWeight: 500 }}>
        {email ? "My account" : "Sign in"}
      </Link>
      <Link href="/cart" className="pill" aria-label={`Cart, ${count} items`}>
        <svg width="14" height="16" viewBox="0 0 14 16" fill="none" stroke="#1B2B47" strokeWidth="1.5" aria-hidden="true">
          <path d="M2 5h10l1 10H1zM4.5 5V3.5a2.5 2.5 0 0 1 5 0V5" />
        </svg>
        Cart ({count})
      </Link>
    </div>
  );
}
