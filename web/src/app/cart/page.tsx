import type { Metadata } from "next";
import { Footer, Header, TopBar } from "@/components/Chrome";
import { Suspense } from "react";
import { CartView } from "@/components/CartView";

export const metadata: Metadata = { title: "Your cart" };

export default function CartPage() {
  return (
    <div className="page">
      <TopBar />
      <Header />
      <main id="main" className="narrow narrow--wide">
        <h1 className="pagehead__title pagehead__title--sm">Your cart</h1>
        <Suspense><CartView /></Suspense>
      </main>
      <Footer />
    </div>
  );
}
