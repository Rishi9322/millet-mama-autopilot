"use client";
// The only client-side code: a submit button that shows progress, and a copy button.
import { useState } from "react";
import { useFormStatus } from "react-dom";

const STYLES = {
  primary: "bg-bajra text-white hover:bg-bajra/90",
  quiet: "border border-line bg-white hover:bg-stone",
  danger: "border border-ragi/40 bg-white text-ragi hover:bg-ragi/5",
};

export function SubmitButton({ children, pending, variant = "primary", disabled }: {
  children: React.ReactNode; pending?: string; variant?: keyof typeof STYLES; disabled?: boolean;
}) {
  const status = useFormStatus();
  return (
    <button
      type="submit"
      disabled={disabled || status.pending}
      className={`rounded-md px-3 py-1.5 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50 ${STYLES[variant]}`}
    >
      {status.pending ? (pending ?? "Working...") : children}
    </button>
  );
}

export function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true))}
      className="rounded-md border border-line bg-white px-3 py-1.5 text-sm hover:bg-stone"
    >
      {copied ? "Copied" : "Copy text"}
    </button>
  );
}
