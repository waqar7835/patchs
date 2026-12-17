import { Footer, Header, TopBar } from "@/components/Chrome";
import { Admin } from "@/components/Admin";

export default function AdminPage() {
  return (
    <div className="page">
      <TopBar />
      <Header />
      <main id="main" className="narrow narrow--xwide">
        <h1 className="pagehead__title pagehead__title--sm">Back office</h1>
        <Admin />
      </main>
      <Footer />
    </div>
  );
}
