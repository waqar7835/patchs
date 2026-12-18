import Image from "next/image";
import Link from "next/link";
import { AddToCart } from "./AddToCart";
import { DISCOUNT_TIERS, SITE, formatPrice, typeLabel, type Product } from "@/lib/site";

function Spark({ style }: { style: React.CSSProperties }) {
  return (
    <svg className="hero__spark" width="36" height="32" viewBox="0 0 44 38" style={style} aria-hidden="true">
      <path d="M26 2L10 18h10L12 36 36 14H24z" />
    </svg>
  );
}

export function Hero() {
  return (
    <section className="hero" aria-labelledby="hero-title">
      <Image className="hero__bg hero__bg--machine" src="/images/machine.jpg" alt="" width={118} height={160} />
      <Image className="hero__bg hero__bg--spools" src="/images/spools.jpg" alt="" width={118} height={190} />
      <div className="hero__frame" />
      <div className="hero__text">
        <p className="hero__kicker">EMBROIDERED AND DTF PATCHES</p>
        <h1 id="hero-title" className="hero__title">
          Your artwork,<br />made into patches<br />you&apos;ll be proud of
        </h1>
        <p className="hero__copy">
          Custom runs from {SITE.customMinQty} pieces in {SITE.customLeadDays} days.<br />
          Get {SITE.directDiscount}% off ready-made patches when ordering direct.<br />
          High-quality thread and DTF prints.
        </p>
        <div className="hero__actions">
          <Link href="/custom-request" className="btn btn--primary">Start a custom request</Link>
          <Link href="/ready-made" className="btn btn--ghost-light">Shop ready-made</Link>
        </div>
      </div>
      <div className="hero__cluster" role="img" aria-label="Three sample embroidered patches: Rose, Bolt and Eagle">
        <Image className="hero__patches" src="/images/cluster.png" alt="" width={592} height={822} priority />
        <Spark style={{ left: 350, top: 60, transform: "rotate(18deg)" }} />
        <Spark style={{ left: 380, top: 470, width: 30, height: 26, transform: "rotate(-14deg)" }} />
      </div>
    </section>
  );
}

export function ReadyToShip({ products }: { products: Product[] }) {
  return (
    <section id="ready-made" aria-labelledby="ready-title">
      <div className="section-head">
        <h2 id="ready-title" className="h2">Ready to ship</h2>
        <p className="section-head__note">
          From 1 piece, {SITE.directDiscount}% off, rising to 50% as your cart grows. Mixed designs all count.
        </p>
      </div>
      <ul className="products">
        {products.map((p) => (
          <li key={p.slug} className="product">
            <div className="product__inner">
              <Image className="product__img" src={p.image} alt={`${p.name} patch`} width={140} height={160} />
              <span className="tag">{typeLabel(p.type)}</span>
              <h3 className="product__name"><Link href={`/ready-made/${p.slug}`}>{p.name}</Link></h3>
              <p className="product__price">{formatPrice(p.price, p.currency)}</p>
              <AddToCart product={p} />
            </div>
          </li>
        ))}
      </ul>
      <div className="see-all"><Link href="/ready-made">See all ready-made patches →</Link></div>
    </section>
  );
}

export function Tiers() {
  return (
    <section id="pricing" className="tiers" aria-label="Volume discounts">
      <ul className="tiers__grid">
        {DISCOUNT_TIERS.map((t, i) => (
          <li key={t.min} className={`tier${i === DISCOUNT_TIERS.length - 1 ? " tier--top" : ""}`}>
            <div className="tier__q">{t.min}+ pieces</div>
            <div className="tier__pct">{t.percent}%</div>
            <div className="tier__off">OFF</div>
          </li>
        ))}
      </ul>
      <p className="tiers__note">Volume discounts apply automatically to all ready-made patches in your cart.</p>
    </section>
  );
}

const STEPS = [
  { n: "01", title: "Send artwork", img: "/images/step1.jpg", text: "Upload your design, sketch, or logo. Any format works: PNG, SVG, AI, or PDF.", note: "Takes less than 3 minutes." },
  { n: "02", title: "Approve quote", img: "/images/step2.jpg", text: "We'll send a clear, detailed quote and digital patch preview for your approval.", note: "No payment required yet." },
  { n: "03", title: "We make it", img: "/images/step3.jpg", text: `${SITE.customLeadDays} days production after a ${SITE.depositPercent}% deposit. Our team crafts every stitch with precision.`, note: `${SITE.customMinQty} pieces minimum.` },
  { n: "04", title: "Pay and receive", img: "/images/step4.jpg", text: "Pay the remaining balance before shipping. Tracked delivery straight to your door.", note: "Full tracking provided." },
];

export function HowItWorks() {
  return (
    <section id="process" className="how" aria-labelledby="how-title">
      <div className="how__frame" />
      <h2 id="how-title" className="how__title">How a custom order goes</h2>
      <p className="how__sub">From your initial sketch to finished embroidered and DTF patches in four simple steps.</p>
      <ol className="steps">
        {STEPS.map((s) => (
          <li key={s.n} className="step">
            <div className="step__inner">
              <span className="step__num">{s.n}</span>
              <h3 className="step__title">{s.title}</h3>
              <div className="step__photo">
                <Image src={s.img} alt="" width={122} height={85} />
              </div>
              <p className="step__text">{s.text}</p>
              <p className="step__note">{s.note}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="how__foot">Have questions about the custom process? Visit our Pricing page or contact our team anytime.</p>
    </section>
  );
}

const FACTS = [
  { badge: "100", fs: 22, title: "100 pieces minimum", sub: "Per design, embroidered or DTF" },
  { badge: "20–25", fs: 17, title: "20 to 25 days", sub: "Production and tracked delivery" },
  { badge: "30%", fs: 22, title: "30% deposit to start", sub: "Only after quote approval" },
  { badge: "Balance", fs: 13, title: "Balance before shipping", sub: "With photo proof and tracking" },
];

export function OwnDesign() {
  return (
    <section className="own" aria-labelledby="own-title">
      <div className="own__frame" />
      <div className="own__text">
        <h2 id="own-title" className="own__title">Need your own design? We make it from {SITE.customMinQty} pieces.</h2>
        <p className="own__copy">
          Whether for teams, brands, or events, we turn your artwork into durable, high-density embroidered or DTF
          patches. Send a request today. It takes just 3 minutes and there&apos;s nothing to pay until you approve our quote.
        </p>
        <Link href="/custom-request" className="btn btn--cream">
          Start a custom request <span aria-hidden="true">→</span>
        </Link>
      </div>
      <ul className="facts">
        {FACTS.map((f) => (
          <li key={f.title} className="fact">
            <div className="fact__inner">
              <span className="fact__badge" style={{ fontSize: f.fs }}>{f.badge}</span>
              <div className="fact__title">{f.title}</div>
              <div className="fact__sub">{f.sub}</div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
