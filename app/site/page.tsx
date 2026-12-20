// Millet Mama brand site: a loud, ad-style landing page. Static HTML; client code lives in ./effects.tsx
// (motion) and ./shop.tsx (cart, newsletter, first-party tracking).
import Image from "next/image";
import Link from "next/link";
import { Fragment } from "react";
import { MILLETS, SITE_COPY as C, siteProducts } from "@/lib/site-copy";
import { NOT_ON_SALE } from "@/lib/site-store";
import { Countdown, CountUp, Reveals, ScrollFilm } from "./effects";
import { AddToCart, CartButton, CartDrawer, NewsletterForm, Tracker } from "./shop";
import { AskMama } from "./ask";

const GRAINS = Array.from({ length: 18 }, (_, i) => i); // decorative floating grains in the hero
const NUMBERS = [1400, 4800, 900, 6];
const URL_ = "https://millet.rishi-poddar.site";

// Structured data for search and AI answer engines, built from the same data the page shows.
function jsonLd() {
  const org = { "@type": "Organization", "@id": `${URL_}/site#org`, name: "Millet Mama", url: `${URL_}/site`, logo: `${URL_}/brand/logo.png`, address: { "@type": "PostalAddress", addressLocality: "Pune", addressCountry: "IN" } };
  const graph = [
    org,
    { "@type": "WebSite", "@id": `${URL_}/site#website`, name: "Millet Mama", url: `${URL_}/site`, publisher: { "@id": org["@id"] }, inLanguage: "en-IN" },
    {
      "@type": "ItemList",
      name: "Millet Mama snacks",
      itemListElement: siteProducts().map((p, i) => ({
        "@type": "ListItem",
        position: i + 1,
        item: {
          "@type": "Product",
          sku: p.sku,
          name: p.name,
          brand: { "@type": "Brand", name: "Millet Mama" },
          image: `${URL_}${p.photo ?? "/brand/logo.png"}`,
          description: p.facts,
          offers: {
            "@type": "Offer",
            price: p.price,
            priceCurrency: "INR",
            availability: "https://schema.org/PreOrder",
            url: `${URL_}/site#shelf`,
            ...(p.sku === "MM-RCC-05" && { availabilityStarts: "2027-01-15T00:00:00+05:30" }),
          },
        },
      })),
    },
    {
      "@type": "FAQPage",
      mainEntity: C.faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
    },
  ];
  return JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c");
}

function Pouch({ label, colour, ink, small }: { label: string; colour: string; ink: string; small?: boolean }) {
  return (
    <div className={`mm-pouch${small ? " mm-pouch-sm" : ""}`} style={{ "--c": colour, "--ink": ink } as React.CSSProperties} aria-hidden>
      <span className="mm-pouch-leaf" />
      <span className="mm-pouch-label">{label}</span>
    </div>
  );
}

export default function SitePage() {
  const products = siteProducts();
  const ragi = products.find((p) => p.sku === "MM-RCH-01")!;
  const gift = products.find((p) => p.sku === "MM-GFT-08")!;
  const [h1, sub, ctaShop, ctaMillets] = C.hero;

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd() }} />
      <a href="#shelf" className="mm-skip">Skip to the snacks</a>
      <div className="mm-progress" aria-hidden />
      <Reveals />
      <Tracker />
      <CartButton shopLabel={ctaShop} />
      <CartDrawer copy={C.shop} news={{ cta: C.newsletter[2], note: C.newsletter[3] }} />
      <AskMama />

      <header className="mm-nav">
        <div className="mm-wrap mm-nav-row">
          <Link href="/site" className="mm-brand" aria-label="Millet Mama home">
            <Image src="/brand/logo.png" alt="" width={52} height={52} className="mm-brand-logo" priority />
            <span><span className="mm-green">Millet</span> <span className="mm-orange">Mama</span></span>
          </Link>
          <nav className="mm-links" aria-label="Sections">
            <a href="#shelf">Snacks</a>
            <a href="#millets">Millets</a>
            <a href="#launch">Launch</a>
            <a href="#gift">Gift box</a>
          </nav>
          <a href="#shelf" className="mm-btn mm-btn-sm" data-track="nav-shop">{ctaShop}</a>
        </div>
      </header>

      <main>
        {/* HERO */}
        <section className="mm-hero" id="top">
          <div className="mm-grains" aria-hidden>
            {GRAINS.map((i) => <span key={i} style={{ "--i": i } as React.CSSProperties} />)}
          </div>
          <div className="mm-wrap mm-hero-grid">
            <div className="mm-hero-copy">
              <h1 className="mm-h1">
                {h1.split(" ").map((w, i) => (
                  <Fragment key={i}><span className="mm-pop-word" style={{ "--i": i } as React.CSSProperties}>{w}</span>{" "}</Fragment>
                ))}
              </h1>
              <p className="mm-lead mm-enter" style={{ "--d": "0.7s" } as React.CSSProperties}>{sub}</p>
              <div className="mm-actions mm-enter" style={{ "--d": "0.85s" } as React.CSSProperties}>
                <a href="#shelf" className="mm-btn" data-track="hero-shop">{ctaShop}</a>
                <a href="#millets" className="mm-btn mm-btn-ghost" data-track="hero-millets">{ctaMillets}</a>
              </div>
              <ul className="mm-chips mm-enter" style={{ "--d": "1s" } as React.CSSProperties}>
                <li>No maida</li><li>Tiffin-ready</li><li>Made in Pune</li>
              </ul>
            </div>
            <div className="mm-hero-art mm-enter" style={{ "--d": "0.3s" } as React.CSSProperties}>
              <div className="mm-blob">
                <Image src="/brand/banner.jpg" alt="Millet Mama's grandma with packs of Ragi Chips, Jowar Puffs and Bajra Cookies" fill priority sizes="(max-width: 900px) 92vw, 560px" className="mm-blob-img" />
              </div>
              <div className="mm-burst"><span>from<br /><b>Rs 89</b></span></div>
              <div className="mm-sticker mm-sticker-a">Ragi Chips: baked not fried</div>
              <div className="mm-sticker mm-sticker-b">Grandma-approved</div>
            </div>
          </div>
        </section>

        {/* RIBBONS */}
        <div className="mm-ribbons" aria-hidden>
          {[0, 1].map((r) => (
            <div key={r} className={`mm-ribbon mm-ribbon-${r}`}>
              <div className="mm-ribbon-track">
                {[...C.ribbon, ...C.ribbon, ...C.ribbon].map((w, i) => <span key={i}>{w}<i>✦</i></span>)}
              </div>
            </div>
          ))}
        </div>

        {/* INSIDE THE PACK: scroll-scrubbed film from ASSESTS/millet-mama-inside-pack-frames */}
        <section className="mm-inside" aria-labelledby="mm-inside-h">
          <h2 id="mm-inside-h" className="mm-inside-h">{C.inside[0]}</h2>
          <ScrollFilm
            count={136}
            base="/brand/inside/f"
            captions={C.inside.slice(1)}
            label="Short film: a pack of Ragi Chips opens into a village where millet characters cook, and they cheer over a crunchy chip"
          >
            <AddToCart sku={ragi.sku} name={ragi.name} price={ragi.price} label={`${C.shop[0]}: Ragi Chips, Rs ${ragi.price}`} added={C.shop[1]} />
          </ScrollFilm>
        </section>

        {/* SHELF */}
        <section className="mm-section" id="shelf">
          <div className="mm-wrap">
            <h2 className="mm-h2" data-reveal>{C.shelf[0]}</h2>
            <p className="mm-sub" data-reveal>{C.shelf[1]}</p>
            <ul className="mm-shelf">
              {products.map((p, i) => (
                <li key={p.sku} className="mm-card" data-reveal style={{ "--i": i, "--c": p.colour } as React.CSSProperties}>
                  {p.sku === "MM-RCC-05" && <span className="mm-flag">Soon</span>}
                  <div className="mm-shot">
                    {p.photo
                      ? <Image src={p.photo} alt={`${p.label} pack`} fill sizes="(max-width: 520px) 90vw, (max-width: 1000px) 45vw, 280px" className="mm-shot-img" />
                      : <Pouch label={p.label} colour={p.colour} ink={p.ink} />}
                  </div>
                  <h3 className="mm-card-name">{p.name.replace(/ \(.*\)$/, "")}</h3>
                  <p className="mm-card-blurb">{p.blurb}</p>
                  <ul className="mm-tags">{p.tags.map((t) => <li key={t}>{t}</li>)}</ul>
                  <div className="mm-buy">
                    <p className="mm-price">Rs {p.price}</p>
                    {NOT_ON_SALE.has(p.sku)
                      ? <a href="#launch" className="mm-btn mm-btn-ghost mm-add" data-track="shelf-remind">{C.shop[7]}</a>
                      : <AddToCart sku={p.sku} name={p.name} price={p.price} label={C.shop[0]} added={C.shop[1]} />}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* MILLETS */}
        <section className="mm-section mm-millets" id="millets">
          <div className="mm-wrap">
            <h2 className="mm-h2" data-reveal>{C.millets[0]}</h2>
            <p className="mm-sub" data-reveal>{C.millets[1]}</p>
            <ul className="mm-millet-grid">
              {MILLETS.map((m, i) => (
                <li key={m.name} className="mm-millet" data-reveal style={{ "--i": i, "--g": m.colour } as React.CSSProperties}>
                  <div className="mm-heap" aria-hidden>{Array.from({ length: 14 }, (_, k) => <span key={k} style={{ "--k": k } as React.CSSProperties} />)}</div>
                  <h3>{m.name}</h3>
                  <p className="mm-millet-other">{m.other}</p>
                  <p>{m.fact}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* NUMBERS */}
        <section className="mm-numbers" aria-labelledby="mm-numbers-h">
          <div className="mm-wrap">
            <h2 id="mm-numbers-h" className="mm-h2 mm-on-dark" data-reveal>{C.numbers[0]}</h2>
            <ul className="mm-number-grid">
              {NUMBERS.map((n, i) => (
                <li key={i} data-reveal style={{ "--i": i } as React.CSSProperties}>
                  <b><CountUp to={n} /></b>
                  <span>{C.numbers[i + 1]}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* LAUNCH */}
        <section className="mm-launch" id="launch">
          <div className="mm-cookies" aria-hidden>{[0, 1, 2, 3, 4].map((i) => <span key={i} style={{ "--i": i } as React.CSSProperties} />)}</div>
          <div className="mm-wrap mm-launch-grid">
            <div>
              <h2 className="mm-h2 mm-on-choc" data-reveal>{C.launch[0]}</h2>
              <p className="mm-sub mm-on-choc-soft" data-reveal>{C.launch[1]}</p>
              <Countdown labels={C.launch.slice(2)} />
              <NewsletterForm source="launch" cta={C.shop[7]} note={C.newsletter[3]} dark />
            </div>
            <div className="mm-launch-pouch" data-reveal>
              <Pouch label="Choco Cookies" colour="#4a2418" ink="#ffd9a8" />
            </div>
          </div>
        </section>

        {/* GIFT */}
        <section className="mm-gift" id="gift">
          <div className="mm-kites" aria-hidden>{[0, 1, 2, 3].map((i) => <span key={i} className="mm-kite" style={{ "--i": i } as React.CSSProperties} />)}</div>
          <div className="mm-gift-art">
            <Image src="/brand/gift.webp" alt="Grandma with a big bowl of millet namkeen and Millet Mama packs" fill sizes="100vw" className="mm-gift-img" />
          </div>
          <div className="mm-wrap mm-gift-grid">
            <div className="mm-gift-copy">
              <h2 className="mm-h2" data-reveal>{C.gift[0]}</h2>
              <p className="mm-sub" data-reveal>{C.gift[1]}</p>
              <div data-reveal><AddToCart sku={gift.sku} name={gift.name} price={gift.price} label={`${C.gift[2]} · Rs ${gift.price}`} added={C.shop[1]} /></div>
            </div>
          </div>
        </section>

        {/* NEWSLETTER */}
        <section className="mm-section mm-letter" id="news" aria-labelledby="mm-news-h">
          <div className="mm-wrap mm-letter-box" data-reveal>
            <div className="mm-letter-stamp" aria-hidden>
              <Image src="/brand/logo.png" alt="" width={120} height={120} />
            </div>
            <div>
              <h2 id="mm-news-h" className="mm-h2">{C.newsletter[0]}</h2>
              <p className="mm-sub">{C.newsletter[1]}</p>
              <NewsletterForm source="newsletter" cta={C.newsletter[2]} note={C.newsletter[3]} />
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="mm-section mm-faq" id="faq" aria-labelledby="mm-faq-h">
          <div className="mm-wrap">
            <h2 id="mm-faq-h" className="mm-h2" data-reveal>{C.faqHead[0]}</h2>
            <div className="mm-faq-list">
              {C.faq.map((f) => (
                <details key={f.q} className="mm-faq-item">
                  <summary>{f.q}</summary>
                  <p className="mm-sub">{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* COMMUNITY */}
        <section className="mm-section mm-community">
          <div className="mm-wrap mm-community-row" data-reveal>
            <div>
              <h2 className="mm-h2">{C.community[0]}</h2>
              <p className="mm-sub">{C.community[1]}</p>
            </div>
            <div className="mm-apps">
              <span className="mm-app mm-app-tg">Telegram</span>
              <span className="mm-app mm-app-dc">Discord</span>
            </div>
          </div>
        </section>
      </main>

      <footer className="mm-footer">
        <div className="mm-wrap mm-footer-row">
          <span className="mm-brand"><span className="mm-green">Millet</span> <span className="mm-orange">Mama</span></span>
          <p>{C.footer[0]}</p>
          <p className="mm-fine">{C.footer[1]} <Link href="/">Team: open the autopilot</Link></p>
        </div>
      </footer>
    </>
  );
}
