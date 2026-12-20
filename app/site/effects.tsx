"use client";
// The brand site's only client code: scroll reveals, counting numbers and the launch countdown.
import { useEffect, useState } from "react";
import { track } from "./shop";

/** Adds .is-in to every [data-reveal] element once it scrolls into view. */
export function Reveals() {
  useEffect(() => {
    document.documentElement.classList.add("mm-js");
    const els = document.querySelectorAll<HTMLElement>("[data-reveal]");
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && (e.target.classList.add("is-in"), io.unobserve(e.target))),
      { threshold: 0.18 },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
  return null;
}

/** Counts from 0 to `to` when it first becomes visible. */
export function CountUp({ to }: { to: number }) {
  const [n, setN] = useState(to); // server/no-JS shows the real number
  const [el, setEl] = useState<HTMLSpanElement | null>(null);
  useEffect(() => {
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const start = performance.now();
      const tick = (t: number) => {
        const p = Math.min(1, (t - start) / 1400);
        setN(Math.round(to * (1 - Math.pow(1 - p, 3))));
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      setN(0);
      raf = requestAnimationFrame(tick);
    }, { threshold: 0.5 });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [el, to]);
  return <span ref={setEl}>{n.toLocaleString("en-IN")}</span>;
}

/**
 * Scroll-driven film: the section is tall, its inner stage sticks, and scroll progress picks the frame drawn
 * on the canvas. Every 4th frame loads first so scrubbing works at once; the rest fill in after.
 * Reduced motion: a single still (the last frame) with all captions.
 */
// Share of the gap to the scrolled-to frame closed each animation frame: lower = smoother but laggier.
const EASE = 0.22;

export function ScrollFilm({ count, base, captions, label, scrollVh = 300, focusX = 0.5, children }: {
  count: number; base: string; captions: string[]; label: string;
  children?: React.ReactNode; // call to action shown with the last caption
  scrollVh?: number; // track length: more = slower film
  focusX?: number; // 0..1 horizontal focal point kept in view when "cover" crops a narrow screen
}) {
  const [box, setBox] = useState<HTMLElement | null>(null);
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (!box || !canvas) return;
    const ctx = canvas.getContext("2d")!;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches; // CSS shows the still layout
    const imgs: (HTMLImageElement | null)[] = Array(count).fill(null);
    let want = reduced ? count - 1 : 0; // frame the scroll position asks for (the source of truth)
    let shown = want; // frame on screen: eases toward `want`, so a wheel notch glides instead of jumping
    let finished = false;
    let raf = 0, loop = 0;

    const draw = (at: number) => {
      // nearest loaded frame at or before the wanted one (falls forward if none yet)
      let i = at;
      while (i > 0 && !imgs[i]) i--;
      const img = imgs[i] ?? imgs.find(Boolean);
      if (!img) return;
      const w = canvas.clientWidth, h = canvas.clientHeight, dpr = Math.min(devicePixelRatio, 2);
      if (canvas.width !== Math.round(w * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
      const s = Math.max(canvas.width / img.naturalWidth, canvas.height / img.naturalHeight); // cover
      const dw = img.naturalWidth * s, dh = img.naturalHeight * s;
      const x = Math.min(0, Math.max(canvas.width - dw, canvas.width / 2 - dw * focusX));
      ctx.drawImage(img, x, (canvas.height - dh) / 2, dw, dh);
      canvas.dataset.frame = String(imgs.indexOf(img)); // which frame is on screen (checked by the scroll test)
    };
    // One animation loop while catching up; it stops itself once the frame matches the scroll position.
    const tick = () => {
      const d = want - shown;
      shown = Math.abs(d) < 0.6 ? want : shown + d * EASE;
      draw(Math.round(shown));
      loop = shown === want ? 0 : requestAnimationFrame(tick);
    };
    const glide = () => { if (!loop) loop = requestAnimationFrame(tick); };

    const load = (i: number) => new Promise<void>((done) => {
      const im = new Image();
      im.onload = () => { imgs[i] = im; if (Math.abs(i - Math.round(shown)) < 4) draw(Math.round(shown)); done(); };
      im.onerror = () => done();
      im.src = `${base}${String(i + 1).padStart(3, "0")}.webp`;
    });
    // Coarse to fine: every 8th frame, then every 4th, every 2nd, the rest, so early scrolling is evenly spaced.
    const level = (i: number) => (i % 8 === 0 ? 0 : i % 4 === 0 ? 1 : i % 2 === 0 ? 2 : 3);
    const order = [...Array(count).keys()].sort((a, b) => level(a) - level(b) || a - b);
    if (reduced) order.unshift(count - 1);
    (async () => { for (let k = 0; k < order.length; k += 8) await Promise.all(order.slice(k, k + 8).map(load)); })();

    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const r = box.getBoundingClientRect();
        const p = Math.min(1, Math.max(0, -r.top / (r.height - innerHeight)));
        want = Math.round(p * (count - 1));
        if (r.bottom < 0 || r.top > innerHeight) { shown = want; return; } // off-screen: no work, no catch-up later
        if (p > 0.97 && !finished) { finished = true; track("film_complete"); }
        setStep(Math.min(captions.length - 1, Math.floor(p * captions.length)));
        glide();
      });
    };
    if (!reduced) { addEventListener("scroll", onScroll, { passive: true }); onScroll(); }
    const onResize = reduced ? () => draw(want) : () => { canvas.width = 0; onScroll(); draw(Math.round(shown)); }; // re-measure, not just redraw
    addEventListener("resize", onResize);
    return () => { removeEventListener("scroll", onScroll); removeEventListener("resize", onResize); cancelAnimationFrame(raf); cancelAnimationFrame(loop); };
  }, [box, canvas, count, base, captions.length, focusX]);

  return (
    <div ref={setBox} className="mm-film" style={{ "--film-h": `${scrollVh}vh` } as React.CSSProperties}>
      <div className="mm-film-stage">
        <canvas ref={setCanvas} className="mm-film-canvas" role="img" aria-label={label} />
        <ol className="mm-film-captions">
          {captions.map((c, i) => <li key={i} className={i === step ? "is-on" : ""}>{c}</li>)}
        </ol>
        {children && <div className={`mm-film-cta${step === captions.length - 1 ? " is-on" : ""}`}>{children}</div>}
      </div>
    </div>
  );
}

const LAUNCH =Date.parse("2027-01-15T00:00:00+05:30");

/** Live countdown to the Ragi Choco Cookies launch (India time). */
export function Countdown({ labels }: { labels: string[] }) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const t = () => setLeft(Math.max(0, LAUNCH - Date.now()));
    t();
    const id = setInterval(t, 1000);
    return () => clearInterval(id);
  }, []);
  const s = Math.floor((left ?? 0) / 1000);
  const parts = [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60];
  return (
    <div className="mm-count" role="timer" aria-label="Time until the Ragi Choco Cookies launch">
      {parts.map((v, i) => (
        <div key={i} className="mm-count-cell">
          {/* key on the value re-mounts the number, replaying the pop animation each tick */}
          <span key={left === null ? "x" : v} className="mm-count-num">{left === null ? "--" : String(v).padStart(2, "0")}</span>
          <span className="mm-count-label">{labels[i]}</span>
        </div>
      ))}
    </div>
  );
}
