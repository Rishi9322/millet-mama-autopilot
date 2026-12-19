// Confirm page for the unsubscribe link in every email. The button posts to /api/unsubscribe.
import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Unsubscribe", robots: { index: false } };

export default async function UnsubscribePage({ searchParams }: PageProps<"/site/unsubscribe">) {
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
  const done = one(sp.done);
  return (
    <main className="mm-section">
      <div className="mm-wrap mm-unsub">
        {done === "1" ? (
          <>
            <h1 className="mm-h2">You are unsubscribed</h1>
            <p className="mm-sub">No more snack letters. Changed your mind? Join again any time on the site.</p>
          </>
        ) : done === "0" ? (
          <>
            <h1 className="mm-h2">That link did not work</h1>
            <p className="mm-sub">Use the unsubscribe link from the latest email we sent you.</p>
          </>
        ) : (
          <>
            <h1 className="mm-h2">Leave the snack letter?</h1>
            <p className="mm-sub">We will stop emailing {one(sp.e) || "this address"}.</p>
            <form method="post" action="/api/unsubscribe">
              <input type="hidden" name="e" value={one(sp.e)} />
              <input type="hidden" name="t" value={one(sp.t)} />
              <input type="hidden" name="from" value="page" />
              <button className="mm-btn">Unsubscribe me</button>
            </form>
          </>
        )}
        <p><Link href="/site" className="mm-unsub-back">Back to Millet Mama</Link></p>
      </div>
    </main>
  );
}
