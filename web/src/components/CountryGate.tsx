"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { readCountry, writeCountry, type Country } from "@/lib/client";

/** First visit: ask where the customer is shopping from (sets prices, stock and shipping). */
export function CountryGate() {
  const router = useRouter();
  const [show, setShow] = useState(false);
  useEffect(() => setShow(readCountry() === null), []);
  if (!show) return null;

  const pick = (c: Country) => {
    writeCountry(c);
    window.dispatchEvent(new Event("pn-country"));
    setShow(false);
    router.refresh();
  };

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="gate-title">
      <div className="modal__card">
        <h2 id="gate-title" className="modal__title">Where are you shopping from?</h2>
        <p className="modal__text">We hold stock in both countries, so prices, stock and shipping depend on this. You can change it any time.</p>
        <div className="modal__actions">
          <button type="button" className="btn btn--primary" onClick={() => pick("UK")}>United Kingdom (GBP)</button>
          <button type="button" className="btn btn--outline" onClick={() => pick("US")}>United States (USD)</button>
        </div>
      </div>
    </div>
  );
}
