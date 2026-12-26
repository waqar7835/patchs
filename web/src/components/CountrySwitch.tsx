"use client";

import { useRouter } from "next/navigation";
import { writeCountry, type Country } from "@/lib/client";

/** Shown on a patch that is only sold in the other country. */
export function CountrySwitch({ to }: { to: Country }) {
  const router = useRouter();
  return (
    <button
      type="button"
      className="btn btn--outline"
      onClick={() => {
        writeCountry(to);
        window.dispatchEvent(new Event("pn-country"));
        router.refresh();
      }}
    >
      Shop in the {to === "UK" ? "UK" : "USA"} instead
    </button>
  );
}
