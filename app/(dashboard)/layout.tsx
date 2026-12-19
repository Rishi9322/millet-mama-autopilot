import Link from "next/link";
import { publishNowAction } from "@/app/actions";
import { SubmitButton } from "@/app/client";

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
            <Link href="/site" className="rounded-md px-3 py-1.5 hover:bg-stone">Brand site</Link>
          </nav>
          <form action={publishNowAction} className="ml-auto">
            <SubmitButton pending="Publishing..." variant="quiet">Publish due now</SubmitButton>
          </form>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-8">{children}</main>
    </>
  );
}
