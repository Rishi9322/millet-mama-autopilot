"use client";
// Brand-site shopping and tracking: cart (localStorage), cart button + drawer, add-to-cart, newsletter form,
// and a tiny first-party beacon. Prices shown here are for display; the server re-prices every order.
import { useActionState, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { orderAction, subscribeAction, type FormResult } from "./actions";

// ---------- tracking ----------
function sessionId() {
  let s = sessionStorage.getItem("mm-session");
  if (!s) { s = crypto.randomUUID(); sessionStorage.setItem("mm-session", s); }
  return s;
}
export function track(name: string, extra: { sku?: string; label?: string } = {}) {
  try {
    const body = JSON.stringify({ name, ...extra, session: sessionId() });
    if (!navigator.sendBeacon?.("/api/track", body)) fetch("/api/track", { method: "POST", body, keepalive: true });
  } catch { /* tracking never breaks the page */ }
}

/** page_view once, plus cta_click for any element with data-track="label". */
export function Tracker() {
  useEffect(() => {
    // A visit from one of our posts (?src=telegram&p=<post id>) is credited to that post in Insights.
    const q = new URLSearchParams(location.search), src = q.get("src") ?? "", p = q.get("p") ?? "";
    const fromPost = /^[a-z]{1,12}$/.test(src) && /^[0-9a-f-]{36}$/.test(p);
    track("page_view", { label: fromPost ? `post:${p}:${src}` : document.referrer ? new URL(document.referrer).hostname : "direct" });
    const onClick = (e: MouseEvent) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>("[data-track]");
      if (el) track("cta_click", { label: el.dataset.track });
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);
  return null;
}

// ---------- cart store ----------
type Line = { sku: string; name: string; price: number; qty: number };
const KEY = "mm-cart";
const listeners = new Set<() => void>();
let cache: Line[] | null = null;
const read = (): Line[] => {
  if (cache) return cache;
  try { cache = JSON.parse(localStorage.getItem(KEY) ?? "[]"); } catch { cache = []; }
  return cache!;
};
const write = (lines: Line[]) => { cache = lines; localStorage.setItem(KEY, JSON.stringify(lines)); listeners.forEach((l) => l()); };
const subscribeCart = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };
const EMPTY: Line[] = [];
const useCart = () => useSyncExternalStore(subscribeCart, read, () => EMPTY);

const cart = {
  add(l: Omit<Line, "qty">) {
    const lines = read();
    const hit = lines.find((x) => x.sku === l.sku);
    write(hit ? lines.map((x) => (x.sku === l.sku ? { ...x, qty: Math.min(20, x.qty + 1) } : x)) : [...lines, { ...l, qty: 1 }]);
  },
  set(sku: string, qty: number) { write(read().flatMap((x) => (x.sku !== sku ? [x] : qty > 0 ? [{ ...x, qty: Math.min(20, qty) }] : []))); },
  clear() { write([]); },
};
const OPEN = "mm-cart-open";

// ---------- components ----------
export function AddToCart({ sku, name, price, label, added, className = "" }: { sku: string; name: string; price: number; label: string; added: string; className?: string }) {
  const [done, setDone] = useState(false);
  const t = useRef<ReturnType<typeof setTimeout>>(undefined);
  return (
    <button
      type="button"
      className={`mm-btn mm-add ${done ? "is-done" : ""} ${className}`}
      onClick={() => {
        cart.add({ sku, name, price });
        track("add_to_cart", { sku });
        setDone(true);
        clearTimeout(t.current);
        t.current = setTimeout(() => setDone(false), 1400);
      }}
    >
      {done ? added : label}
    </button>
  );
}

export function CartButton({ shopLabel }: { shopLabel: string }) {
  const lines = useCart();
  const n = lines.reduce((s, l) => s + l.qty, 0);
  const total = lines.reduce((s, l) => s + l.qty * l.price, 0);
  if (!n) return <a href="#shelf" className="mm-fab" data-track="fab-shop">{shopLabel}</a>;
  return (
    <button type="button" className="mm-fab mm-fab-cart" onClick={() => { track("cart_open"); window.dispatchEvent(new Event(OPEN)); }}>
      <span key={n} className="mm-fab-count">{n}</span> Cart · Rs {total}
    </button>
  );
}

export function CartDrawer({ copy, news }: { copy: string[]; news: { cta: string; note: string } }) {
  const [, , title, cta, note, empty, thanks, , thanksBody] = copy;
  const lines = useCart();
  const ref = useRef<HTMLDialogElement>(null);
  const [state, setState] = useState<{ error?: string; done?: boolean; busy?: boolean }>({});
  useEffect(() => {
    const open = () => { setState({}); ref.current?.showModal(); };
    window.addEventListener(OPEN, open);
    return () => window.removeEventListener(OPEN, open);
  }, []);
  const total = lines.reduce((s, l) => s + l.qty * l.price, 0);

  async function placeOrder() {
    setState({ busy: true });
    track("checkout_start");
    const r = await orderAction(lines.map(({ sku, qty }) => ({ sku, qty })), sessionId());
    if (r.ok) { cart.clear(); setState({ done: true }); } else setState({ error: r.error });
  }

  return (
    <dialog ref={ref} className="mm-drawer" aria-labelledby="mm-cart-title" onClick={(e) => e.target === ref.current && ref.current?.close()}>
      <div className="mm-drawer-body">
        <div className="mm-drawer-head">
          <h2 id="mm-cart-title">{title}</h2>
          <button type="button" className="mm-x" aria-label="Close cart" onClick={() => ref.current?.close()}>×</button>
        </div>
        {state.done ? (
          <div className="mm-thanks" role="status">
            <div className="mm-thanks-burst" aria-hidden>{Array.from({ length: 12 }, (_, i) => <span key={i} style={{ "--i": i } as React.CSSProperties} />)}</div>
            <p className="mm-thanks-big">{thanks}</p>
            <p>{thanksBody}</p>
            <NewsletterForm source="order" cta={news.cta} note={news.note} />
          </div>
        ) : !lines.length ? (
          <p>{empty}</p>
        ) : (
          <>
            <ul className="mm-lines">
              {lines.map((l) => (
                <li key={l.sku}>
                  <span className="mm-line-name">{l.name}</span>
                  <span className="mm-qty">
                    <button type="button" aria-label={`One less ${l.name}`} onClick={() => cart.set(l.sku, l.qty - 1)}>−</button>
                    <output aria-live="polite">{l.qty}</output>
                    <button type="button" aria-label={`One more ${l.name}`} onClick={() => cart.set(l.sku, l.qty + 1)}>+</button>
                  </span>
                  <span className="mm-line-price">Rs {l.qty * l.price}</span>
                </li>
              ))}
            </ul>
            <p className="mm-total">Total <b>Rs {total}</b></p>
            <div className="mm-checkout">
              {state.error && <p className="mm-err" role="alert">{state.error}</p>}
              <button type="button" className="mm-btn" disabled={state.busy} onClick={placeOrder}>{state.busy ? "Placing..." : `${cta} · Rs ${total}`}</button>
              <p className="mm-fine-dark">{note}</p>
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}

export function NewsletterForm({ source, cta, note, dark }: { source: string; cta: string; note: string; dark?: boolean }) {
  const [state, action, pending] = useActionState<FormResult, FormData>(subscribeAction, null);
  const [session, setSession] = useState("");
  return (
    <form action={action} className={`mm-news ${dark ? "mm-news-dark" : ""}`} onFocus={() => !session && setSession(sessionId())}>
      {state?.ok ? (
        <p className="mm-news-ok" role="status">{state.message}</p>
      ) : (
        <>
          <label htmlFor={`mm-news-${source}`} className="mm-sr">Email address</label>
          <div className="mm-news-row">
            <input id={`mm-news-${source}`} name="email" type="email" required autoComplete="email" placeholder="name@example.com" />
            <button className="mm-btn" disabled={pending}>{pending ? "Joining..." : cta}</button>
          </div>
          <input type="hidden" name="source" value={source} />
          <input type="hidden" name="session" value={session} />
          <input type="text" name="website" tabIndex={-1} autoComplete="off" className="mm-hp" aria-hidden />
          {state && !state.ok && <p className="mm-err" role="alert">{state.error}</p>}
          <p className="mm-news-note">{note}</p>
        </>
      )}
    </form>
  );
}
