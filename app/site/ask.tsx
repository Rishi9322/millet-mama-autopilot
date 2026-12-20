"use client";
// "Ask Mama" for shoppers: a chat in the same slide-in drawer as the cart. History stays in this tab only,
// replies are shown as plain text.
import { useEffect, useRef, useState, useTransition } from "react";
import { askShopMama } from "./actions";

type Msg = { role: "user" | "model"; text: string; error?: boolean };
const STARTERS = ["Which snack is best with chai?", "What's the difference between ragi, jowar and bajra?", "Which snacks have no added sugar?"];

export function AskMama() {
  const ref = useRef<HTMLDialogElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [pending, start] = useTransition();
  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [msgs, pending]);

  function send(text: string) {
    const q = text.trim().slice(0, 500);
    if (!q || pending) return;
    const next: Msg[] = [...msgs, { role: "user", text: q }];
    setMsgs(next);
    setInput("");
    start(async () => {
      const r = await askShopMama(next.filter((m) => !m.error).slice(-10).map(({ role, text }) => ({ role, text })))
        .catch(() => ({ ok: false as const, error: "Couldn't reach Mama. Try again." }));
      setMsgs((m) => [...m, r.ok ? { role: "model", text: r.reply } : { role: "model", text: r.error, error: true }]);
    });
  }

  return (
    <>
      <button type="button" className="mm-fab mm-fab-ask" aria-haspopup="dialog" onClick={() => ref.current?.showModal()}>Ask Mama</button>
      <dialog ref={ref} className="mm-drawer" aria-labelledby="mm-ask-title" onClick={(e) => e.target === ref.current && ref.current?.close()}>
        <div className="mm-drawer-body mm-ask">
          <div className="mm-drawer-head">
            <h2 id="mm-ask-title">Ask Mama</h2>
            <button type="button" className="mm-x" aria-label="Close Ask Mama" onClick={() => ref.current?.close()}>×</button>
          </div>
          <div className="mm-ask-log" role="log" aria-live="polite">
            {msgs.length === 0 && (
              <>
                <p>Hi! Ask me about our millet snacks, prices, or easy ways to eat millets. I can&apos;t give health advice.</p>
                {STARTERS.map((s) => <button key={s} type="button" className="mm-ask-chip" onClick={() => send(s)}>{s}</button>)}
              </>
            )}
            {msgs.map((m, i) => (
              <p key={i} className={m.role === "user" ? "mm-ask-me" : m.error ? "mm-ask-err" : "mm-ask-mama"}>
                <span className="sr-only">{m.role === "user" ? "You: " : "Mama: "}</span>{m.text}
              </p>
            ))}
            {pending && <p className="mm-ask-mama" aria-busy="true">Mama is thinking...</p>}
            <div ref={endRef} />
          </div>
          <form className="mm-ask-form" onSubmit={(e) => { e.preventDefault(); send(input); }}>
            <label htmlFor="mm-ask-input" className="sr-only">Your question</label>
            <input id="mm-ask-input" value={input} maxLength={500} autoComplete="off" placeholder="Ask about our snacks..." onChange={(e) => setInput(e.target.value)} />
            <button type="submit" className="mm-btn mm-btn-sm" disabled={pending || !input.trim()}>Send</button>
          </form>
        </div>
      </dialog>
    </>
  );
}
