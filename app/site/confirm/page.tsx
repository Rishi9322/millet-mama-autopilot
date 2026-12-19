// Landing page for the confirm link in the signup email. The button posts to /api/confirm.
import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Confirm your email", robots: { index: false } };

export default async function ConfirmPage({ searchParams }: PageProps<"/site/confirm">) {
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
  const done = one(sp.done);
  return (
    <main className="mm-section">
      <div className="mm-wrap mm-unsub">
        {done === "1" ? (
          <>
            <h1 className="mm-h2">You are on the list</h1>
            <p className="mm-sub">The next snack letter comes to your inbox. Ragi Choco Cookies land on 15 January, and you will hear first.</p>
          </>
        ) : done === "0" ? (
          <>
            <h1 className="mm-h2">That link did not work</h1>
            <p className="mm-sub">Use the confirm link from the latest email we sent you, or sign up again on the site.</p>
          </>
        ) : (
          <>
            <h1 className="mm-h2">Confirm your snack letter</h1>
            <p className="mm-sub">We will send the Millet Mama snack letter to {one(sp.e) || "this address"}, about once a month.</p>
            <form method="post" action="/api/confirm">
              <input type="hidden" name="e" value={one(sp.e)} />
              <input type="hidden" name="t" value={one(sp.t)} />
              <button className="mm-btn">Confirm my email</button>
            </form>
          </>
        )}
        <p><Link href="/site" className="mm-unsub-back">Back to Millet Mama</Link></p>
      </div>
    </main>
  );
}
