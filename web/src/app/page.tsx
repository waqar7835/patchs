import { Footer, Header, TopBar } from "@/components/Chrome";
import { Hero, HowItWorks, OwnDesign, ReadyToShip, Tiers } from "@/components/Home";
import { getProducts } from "@/lib/api";

export default async function HomePage() {
  const products = await getProducts("UK");
  return (
    <div className="page">
      <TopBar variant="home" />
      <Header variant="home" />
      <main id="main">
        <Hero />
        <ReadyToShip products={products} />
        <Tiers />
        <HowItWorks />
        <OwnDesign />
      </main>
      <Footer />
    </div>
  );
}
