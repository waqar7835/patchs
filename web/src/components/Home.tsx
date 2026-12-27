import Image from "next/image";
import Link from "next/link";
import { AddToCart } from "./AddToCart";
import { Pic } from "./Pic";
import { formatPrice, typeLabel, type Product, type Site } from "@/lib/site";

export function Hero({ site: SITE }: { site: Site }) {
  const facts = [
    [SITE.customMinQty, "pieces minimum for custom"],
    [SITE.customLeadDays, "days to make a custom run"],
    [SITE.readyMadeLeadDays, "days for ready-made to ship"],
  ];
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero__card">
        <div className="hero__text">
          <h1 id="hero-title" className="hero__title">Your artwork, made into patches you&apos;ll be proud of</h1>
          <p className="hero__copy">
            Custom embroidered and DTF patches from {SITE.customMinQty} pieces, or ready-made designs from just one.
          </p>
          <div className="hero__actions">
            <Link href="/custom-request" className="btn hero__btn hero__btn--main">Start a custom request</Link>
            <Link href="/ready-made" className="btn hero__btn">Shop ready-made</Link>
          </div>
        </div>
        <div className="hero__media">
          <Image className="hero__photo" src="/images/hero-workshop.webp" alt="Sewing bench with thread, denim and finished patches" width={1124} height={788} sizes="(max-width: 900px) 100vw, 580px" quality={90} priority />
          <Image className="hero__patch" src="/images/hero-eagle.webp" alt="Embroidered eagle patch" width={696} height={696} sizes="200px" quality={90} priority />
        </div>
      </div>
      <ul className="hero__facts">
        {facts.map(([value, label]) => <li key={label}><strong>{value}</strong> {label}</li>)}
      </ul>
    </section>
  );
}

/** Up to four patches, shown as shop tags hanging from a wooden rail. */
export function ReadyToShip({ products }: { products: Product[] }) {
  return (
    <section id="ready-made" className="ready" aria-labelledby="ready-title">
      <div className="ready__head">
        <h2 id="ready-title" className="h2">Ready to ship</h2>
        <Link href="/ready-made" className="ready__all">
          See all ready-made patches
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
        </Link>
      </div>
      <ul className="rail">
        {products.map((p) => <HangTag key={p.slug} product={p} />)}
      </ul>
    </section>
  );
}

function HangTag({ product: p }: { product: Product }) {
  const href = `/ready-made/${p.slug}`;
  return (
    <li className="hangtag">
      <svg className="hangtag__string" width="60" height="62" viewBox="0 0 60 62" aria-hidden="true"><path d="M23 0V12L30 54L37 12V0" /></svg>
      <div className="hangtag__card">
        {/* The name below is the link people hear; this one is only a bigger click area. */}
        <Link href={href} tabIndex={-1} aria-hidden="true">
          <Pic className="hangtag__img" src={p.image} alt="" width={280} height={320} />
        </Link>
        <h3 className="hangtag__name"><Link href={href}>{p.name}</Link></h3>
        <div className="hangtag__buy">
          <div>
            {p.price !== null && <strong className="hangtag__price">{formatPrice(p.price, p.currency)}</strong>}
            <span className="hangtag__type">{typeLabel(p.type)}</span>
          </div>
          <AddToCart product={p} compact buyNow={false} />
        </div>
      </div>
    </li>
  );
}

export function Tiers({ site: SITE }: { site: Site }) {
  return (
    <section id="pricing" className="tiers" aria-label="Volume discounts">
      <ul className="tiers__grid">
        {SITE.tiers.map((t, i) => (
          <li key={t.min} className={`tier${i === SITE.tiers.length - 1 ? " tier--top" : ""}`}>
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

const steps = (SITE: Site) => [
  { n: "01", title: "Send artwork", img: "/images/step1.jpg", text: "Upload your design, sketch, or logo. Any format works: PNG, SVG, AI, or PDF.", note: "Takes less than 3 minutes." },
  { n: "02", title: "Approve quote", img: "/images/step2.jpg", text: "We'll send a clear, detailed quote and digital patch preview for your approval.", note: "No payment required yet." },
  { n: "03", title: "We make it", img: "/images/step3.jpg", text: `${SITE.customLeadDays} days production after a ${SITE.depositPercent}% deposit. Our team crafts every stitch with precision.`, note: `${SITE.customMinQty} pieces minimum.` },
  { n: "04", title: "Pay and receive", img: "/images/step4.jpg", text: "Pay the remaining balance before shipping. Tracked delivery straight to your door.", note: "Full tracking provided." },
];

export function HowItWorks({ site }: { site: Site }) {
  return (
    <section id="process" className="how" aria-labelledby="how-title">
      <div className="how__frame" />
      <h2 id="how-title" className="how__title">How a custom order goes</h2>
      <p className="how__sub">From your initial sketch to finished embroidered and DTF patches in four simple steps.</p>
      <ol className="steps">
        {steps(site).map((s) => (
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
      <p className="how__foot">Have questions about the custom process? Read <Link href="/our-process">our process</Link> or <Link href="/contact">contact our team</Link> anytime.</p>
    </section>
  );
}

const facts = (SITE: Site) => [
  { badge: `${SITE.customMinQty}`, fs: 22, title: `${SITE.customMinQty} pieces minimum`, sub: "Per design, embroidered or DTF" },
  { badge: SITE.customLeadDays.replace(" to ", "–"), fs: 17, title: `${SITE.customLeadDays} days`, sub: "Production and tracked delivery" },
  { badge: `${SITE.depositPercent}%`, fs: 22, title: `${SITE.depositPercent}% deposit to start`, sub: "Only after quote approval" },
  { badge: "Balance", fs: 13, title: "Balance before shipping", sub: "With photo proof and tracking" },
];

export function OwnDesign({ site: SITE }: { site: Site }) {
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
        {facts(SITE).map((f) => (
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
