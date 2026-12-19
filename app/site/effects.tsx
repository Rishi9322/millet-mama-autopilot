"use client";
// The brand site's only client code: scroll reveals, counting numbers and the launch countdown.
import { useEffect, useState } from "react";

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

const LAUNCH = Date.parse("2027-01-15T00:00:00+05:30");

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
