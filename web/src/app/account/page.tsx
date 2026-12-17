import { Footer, Header, TopBar } from "@/components/Chrome";
import { Overview } from "@/components/Overview";

export default function AccountPage() {
  return (
    <div className="page">
      <TopBar />
      <Header />
      <main id="main" className="narrow narrow--wide">
        <h1 className="pagehead__title pagehead__title--sm">My account</h1>
        <Overview showSignOut />
      </main>
      <Footer />
    </div>
  );
}
