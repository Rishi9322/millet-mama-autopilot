"use client";
// "Ask Mama" floating chat. History stays in this component's state only; every reply is rendered as plain text.
import { useEffect, useRef, useState, useTransition } from "react";
import { askAssistant, createTopicFromAssistant, type AskResult } from "./assistant-actions";
import { SubmitButton, CopyButton } from "@/app/client";

type Msg = { role: "user" | "model"; text: string; extra?: Extract<AskResult, { ok: true }>; error?: boolean };

const PILL = "rounded-full border-2 border-[#12452a] font-semibold shadow-[3px_3px_0_#12452a] transition active:translate-x-[2px] active:translate-y-[2px] active:shadow-[1px_1px_0_#12452a] disabled:opacity-50";
const STARTERS = ["Suggest 3 topics for pillars we are behind on", "What is scheduled next?", "Draft a Telegram post about Ragi Chips"];

export function Assistant() {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [pending, start] = useTransition();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => { if (open) inputRef.current?.focus(); }, [open]);
  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [msgs, pending]);

  const close = () => { setOpen(false); toggleRef.current?.focus(); };

  function send(text: string) {
    const q = text.trim().slice(0, 1000);
    if (!q || pending) return;
    const next: Msg[] = [...msgs, { role: "user", text: q }];
    setMsgs(next);
    setInput("");
    // The model sees its own drafts too, so "make it shorter" works.
    const history = next.filter((m) => !m.error).slice(-10).map((m) => ({ role: m.role, text: m.extra?.draft ? `${m.text}\n\nDraft (${m.extra.draft.channel}): ${m.extra.draft.body}` : m.text }));
    start(async () => {
      const r = await askAssistant(history).catch(() => ({ ok: false as const, error: "Could not reach the server. Try again." }));
      setMsgs((m) => [...m, r.ok ? { role: "model", text: r.reply, extra: r } : { role: "model", text: r.error, error: true }]);
    });
  }

  return (
    <>
      <button
        ref={toggleRef}
        type="button"
        onClick={() => (open ? close() : setOpen(true))}
        aria-expanded={open}
        aria-controls="ask-mama"
        className={`${PILL} fixed bottom-4 right-4 z-40 bg-[#e0672c] px-5 py-3 text-white`}
      >
        {open ? "Close" : "Ask Mama"}
      </button>

      {open && (
        <div
          id="ask-mama"
          role="dialog"
          aria-labelledby="ask-mama-title"
          onKeyDown={(e) => e.key === "Escape" && close()}
          className="fixed inset-x-0 bottom-0 z-50 flex max-h-[85dvh] flex-col rounded-t-2xl border-2 border-[#12452a] bg-[#fbf1de] text-[#12452a] shadow-[0_-4px_0_#12452a] motion-safe:animate-[askmama_150ms_ease-out] sm:inset-x-auto sm:bottom-20 sm:right-4 sm:h-[34rem] sm:w-[24rem] sm:rounded-2xl sm:shadow-[5px_5px_0_#12452a]"
        >
          <style>{"@keyframes askmama{from{opacity:0;transform:translateY(8px)}}"}</style>
          <div className="flex items-center justify-between border-b-2 border-[#12452a] px-4 py-3">
            <h2 id="ask-mama-title" className="font-display text-lg font-bold">Ask Mama</h2>
            <button type="button" onClick={close} className="rounded-full px-2 text-sm underline">Close <span className="sr-only">assistant</span></button>
          </div>

          <div role="log" aria-live="polite" className="flex flex-1 flex-col gap-3 overflow-y-auto px-4 py-3 text-sm">
            {msgs.length === 0 && (
              <div className="flex flex-col gap-2">
                <p>Hi! Ask me about products, brand rules, what is scheduled, or for topic ideas and quick drafts.</p>
                {STARTERS.map((s) => (
                  <button key={s} type="button" onClick={() => send(s)} className="rounded-full border border-[#1f6b3a] bg-white px-3 py-1.5 text-left hover:bg-[#f2b33d]/20">{s}</button>
                ))}
              </div>
            )}
            {msgs.map((m, i) => (
              <div key={i} className={m.role === "user" ? "self-end max-w-[85%] rounded-2xl bg-[#1f6b3a] px-3 py-2 text-white" : "max-w-[95%]"}>
                <p className={`whitespace-pre-wrap ${m.error ? "text-[#9c4a2f]" : ""}`}><span className="sr-only">{m.role === "user" ? "You: " : "Mama: "}</span>{m.text}</p>
                {m.extra?.topics.map((t) => (
                  <form key={t.title} action={createTopicFromAssistant} className="mt-2 rounded-xl border border-[#1f6b3a]/40 bg-white p-3">
                    <p className="font-semibold">{t.title}</p>
                    <p className="text-xs opacity-75">{t.pillar}{t.sku ? `, ${t.sku}` : ""}</p>
                    <input type="hidden" name="title" value={t.title} />
                    <input type="hidden" name="pillar" value={t.pillar} />
                    <input type="hidden" name="sku" value={t.sku ?? ""} />
                    <div className="mt-2"><SubmitButton pending="Opening...">Create drafts from this</SubmitButton></div>
                  </form>
                ))}
                {m.extra?.draft && (
                  <div className="mt-2 rounded-xl border border-[#1f6b3a]/40 bg-white p-3">
                    <p className="text-xs font-semibold uppercase tracking-wide opacity-75">Draft for {m.extra.draft.channel.replace("_draft", "")}</p>
                    <p className="mt-1 whitespace-pre-wrap">{m.extra.draft.body}</p>
                    {m.extra.checks && (
                      <div className="mt-2 text-xs">
                        {m.extra.checks.violations.length === 0
                          ? <p className="font-semibold text-[#1f6b3a]">Passes all brand rules</p>
                          : <>
                              <p className={`font-semibold ${m.extra.checks.blocked ? "text-[#9c4a2f]" : "text-[#b7791f]"}`}>{m.extra.checks.blocked ? "Blocked by brand rules" : "Needs a human check"}</p>
                              <ul className="list-disc pl-4">{m.extra.checks.violations.map((v, j) => <li key={j}>{v.severity === "block" ? "Blocked: " : "Warning: "}{v.message}</li>)}</ul>
                            </>}
                      </div>
                    )}
                    <div className="mt-2"><CopyButton text={m.extra.draft.body} /></div>
                  </div>
                )}
              </div>
            ))}
            {pending && <p className="opacity-70">Mama is thinking...</p>}
            <div ref={endRef} />
          </div>

          <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="flex items-end gap-2 border-t-2 border-[#12452a] p-3">
            <label htmlFor="ask-mama-input" className="sr-only">Message for Mama</label>
            <textarea
              id="ask-mama-input"
              ref={inputRef}
              value={input}
              maxLength={1000}
              rows={2}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input); } }}
              placeholder="Ask about products, rules, the plan..."
              className="flex-1 resize-none rounded-xl border-2 border-[#12452a]/30 bg-white px-3 py-2 text-sm"
            />
            <button type="submit" disabled={pending || !input.trim()} className={`${PILL} bg-[#f2b33d] px-4 py-2 text-sm text-[#12452a]`}>Send</button>
          </form>
        </div>
      )}
    </>
  );
}
