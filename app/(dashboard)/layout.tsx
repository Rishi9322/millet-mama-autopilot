import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { publishNowAction } from "@/app/actions";
import { logoutAction } from "@/app/auth-actions";
import { currentUser } from "@/app/guard";
import { NavLink, SubmitButton } from "@/app/client";
import { Assistant } from "./assistant";

const NAV = [
  { href: "/", label: "Calendar" },
  { href: "/create", label: "Create" },
  { href: "/queue", label: "Queue" },
  { href: "/history", label: "History" },
  { href: "/insights", label: "Insights" },
] as const;

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="border-b-2 border-bajra/15 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-3 px-5 py-3">
          <Link href="/" className="flex items-center gap-2.5 rounded-full">
            <Image src="/brand/logo.png" alt="" width={44} height={44} className="rounded-full" priority />
            <span className="font-display text-2xl leading-none font-extrabold">
              <span className="text-bajra">Millet</span> <span className="text-saffron">Mama</span>
              <span className="ml-2 rounded-full bg-stone px-2 py-0.5 align-middle font-sans text-xs font-semibold text-muted">autopilot</span>
            </span>
          </Link>
          <div className="ml-auto flex items-center gap-2 md:order-last">
            <form action={publishNowAction}>
              <SubmitButton pending="Publishing..." variant="quiet">Publish due now</SubmitButton>
            </form>
            <Suspense fallback={null}><LogOut /></Suspense>
          </div>
          <nav aria-label="Dashboard" className="-mx-1 flex w-full gap-1 overflow-x-auto px-1 md:w-auto">
            {NAV.map((n) => <NavLink key={n.href} href={n.href}>{n.label}</NavLink>)}
            <Link href="/site" className="inline-flex min-h-11 items-center rounded-full px-4 text-[0.95rem] font-semibold whitespace-nowrap text-saffron-ink hover:bg-stone">
              Brand site
            </Link>
          </nav>
        </div>
      </header>
      {/* pb-28 keeps the bottom-right corner clear for the floating helper bot. */}
      <main className="mx-auto max-w-6xl px-5 pt-8 pb-28">{children}</main>
      <Assistant />
    </>
  );
}

// Reads the session cookie, so it streams in on its own instead of making the whole header dynamic.
async function LogOut() {
  const user = await currentUser();
  if (!user) return null; // auth off (local dev without APP_PASSWORD)
  return (
    <form action={logoutAction}>
      <button className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-semibold text-muted hover:bg-stone hover:text-ink" title={`Logged in as ${user}`}>
        Log out
      </button>
    </form>
  );
}
