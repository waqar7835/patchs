import type { Metadata } from "next";
import { Suspense } from "react";
import { Footer, Header, TopBar } from "@/components/Chrome";
import { SignInForm } from "@/components/SignInForm";

export const metadata: Metadata = { title: "Sign in | Patch Needle" };

export default function SignInPage() {
  return (
    <div className="page">
      <TopBar />
      <Header />
      <main id="main" className="narrow">
        <h1 className="pagehead__title pagehead__title--sm">Sign in</h1>
        <Suspense>
          <SignInForm />
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}
