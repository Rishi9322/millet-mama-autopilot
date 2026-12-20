import Image from "next/image";
import Link from "next/link";

// Login and registration: the dashboard's own header mark and card, without the nav.
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col px-5 pt-[12vh] pb-12">
      <Link href="/site" className="flex items-center gap-2.5 self-start rounded-full">
        <Image src="/brand/logo.png" alt="" width={44} height={44} className="rounded-full" priority />
        <span className="font-display text-2xl leading-none font-extrabold">
          <span className="text-bajra">Millet</span> <span className="text-saffron">Mama</span>
          <span className="ml-2 rounded-full bg-white px-2 py-0.5 align-middle font-sans text-xs font-semibold text-muted">autopilot</span>
        </span>
      </Link>
      {children}
    </main>
  );
}
