import { Footer, Header, TopBar } from "@/components/Chrome";
import { Detail } from "@/components/Detail";

export default async function Page({ params }: { params: Promise<{ number: string }> }) {
  const { number } = await params;
  return (
    <div className="page">
      <TopBar />
      <Header />
      <main id="main" className="narrow narrow--wide">
        <Detail kind="requests" number={number} />
      </main>
      <Footer />
    </div>
  );
}
