"use client";
// The only client-side code: a submit button that shows progress, a copy button, and the active nav link.
import { useState } from "react";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function SubmitButton({ children, pending, variant = "primary", disabled }: {
  children: React.ReactNode; pending?: string; variant?: "primary" | "quiet" | "danger"; disabled?: boolean;
}) {
  const status = useFormStatus();
  return (
    <button type="submit" disabled={disabled || status.pending} className={`btn btn-${variant}`}>
      {status.pending ? (pending ?? "Working...") : children}
    </button>
  );
}

export function CopyButton({ text, label = "Copy text" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true))}
      className="btn btn-quiet"
    >
      {copied ? "Copied" : label}
    </button>
  );
}

export function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  const path = usePathname();
  const active = href === "/" ? path === "/" : path.startsWith(href);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`inline-flex min-h-11 items-center rounded-full px-3 text-[0.95rem] font-semibold transition-colors ${
        active ? "bg-bajra text-white" : "text-ink hover:bg-stone hover:text-deep"
      }`}
    >
      {children}
    </Link>
  );
}
