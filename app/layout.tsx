import type { Metadata } from "next";
import Link from "next/link";
import { Bricolage_Grotesque, Instrument_Sans } from "next/font/google";
import { publishNowAction } from "./actions";
import { SubmitButton } from "./client";
import "./globals.css";

const bricolage = Bricolage_Grotesque({ variable: "--font-bricolage", subsets: ["latin"] });
const instrument = Instrument_Sans({ variable: "--font-instrument", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Millet Mama Autopilot",
  description: "Plan, write, check and publish Millet Mama's posts on schedule.",
};

const NAV = [
  { href: "/", label: "Calendar" },
  { href: "/create", label: "Create" },
  { href: "/queue", label: "Queue" },
  { href: "/history", label: "History" },
] as const;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${bricolage.variable} ${instrument.variable} antialiased`}>
      <body className="min-h-screen font-sans">
        <header className="border-b border-line bg-white">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 gap-y-2 px-5 py-3">
            <Link href="/" className="font-display text-xl font-bold tracking-tight">
              Millet Mama <span className="font-normal text-muted">autopilot</span>
            </Link>
            <nav className="flex gap-1 text-sm">
              {NAV.map((n) => (
                <Link key={n.href} href={n.href} className="rounded-md px-3 py-1.5 hover:bg-stone">
                  {n.label}
                </Link>
              ))}
            </nav>
            <form action={publishNowAction} className="ml-auto">
              <SubmitButton pending="Publishing..." variant="quiet">Publish due now</SubmitButton>
            </form>
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-5 py-8">{children}</main>
      </body>
    </html>
  );
}
