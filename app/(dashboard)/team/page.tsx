import { connection } from "next/server";
import { asc } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { users } from "@/lib/schema";
import { authOn } from "@/lib/auth";
import { fmtIST } from "@/lib/time";
import { currentUser } from "@/app/guard";
import { CopyButton, SubmitButton } from "@/app/client";
import { removeUserAction } from "../team-actions";

const th = "py-1 font-normal";

export default async function TeamPage() {
  await connection();
  const [rows, user] = await Promise.all([
    (await getDb()).select({ email: users.email, name: users.name, createdAt: users.createdAt }).from(users).orderBy(asc(users.createdAt)),
    currentUser(),
  ]);
  const founder = !authOn() || user === "founder";
  const invite = process.env.INVITE_CODE;

  return (
    <div className="flex flex-col gap-10">
      <div>
        <h1 className="font-display text-4xl leading-tight font-extrabold text-deep">Team</h1>
        <p className="mt-1 text-sm text-muted">Everyone who can plan, approve and schedule posts. Teammates join with the invite code.</p>
      </div>

      <section>
        <h2 className="font-display text-2xl font-extrabold text-deep">Members</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-muted"><th className={th}>Name</th><th className={th}>Log in with</th><th className={th}>Role</th><th className={th}>Joined (IST)</th>{founder && <th className={th}><span className="sr-only">Remove</span></th>}</tr></thead>
            <tbody>
              <tr className="border-t border-line">
                <td className="py-2 pr-3 font-medium">Founder</td><td className="py-2 pr-3">founder</td><td className="py-2 pr-3">Founder</td><td className="py-2 pr-3 text-muted">Set up with the app</td>{founder && <td />}
              </tr>
              {rows.map((r) => (
                <tr key={r.email} className="border-t border-line align-middle">
                  <td className="py-2 pr-3 font-medium">{r.name}{r.email.endsWith("@demo.example") && <span className="ml-2 rounded-full bg-jowar px-2 py-0.5 text-xs font-semibold">demo</span>}</td>
                  <td className="py-2 pr-3">{r.email}</td>
                  <td className="py-2 pr-3">Team member</td>
                  <td className="py-2 pr-3">{fmtIST(r.createdAt)}</td>
                  {founder && (
                    <td className="py-1 text-right">
                      <details className="inline-block text-left">
                        <summary className="inline-flex min-h-11 cursor-pointer items-center rounded-full px-3 font-semibold text-ragi hover:bg-stone">Remove</summary>
                        <form action={removeUserAction} className="mt-1 flex flex-col items-end gap-2">
                          <input type="hidden" name="email" value={r.email} />
                          <p className="text-muted">{r.name} is logged out and can&apos;t log in again.</p>
                          <SubmitButton pending="Removing..." variant="quiet">Remove {r.name}</SubmitButton>
                        </form>
                      </details>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && <p className="mt-3 text-sm text-muted">No teammates yet. Share the invite code to add one.</p>}
        </div>
      </section>

      {founder && (
        <section>
          <h2 className="font-display text-2xl font-extrabold text-deep">Invite a teammate</h2>
          {invite ? (
            <>
              <p className="text-sm text-muted">Send them to /register with this code. Anyone with the code can make an account, so share it only with the team.</p>
              <details className="card mt-3 max-w-md p-4">
                <summary className="cursor-pointer font-medium text-bajra">Show invite code</summary>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <code className="rounded bg-stone px-2 py-1 text-base">{invite}</code>
                  <CopyButton text={invite} label="Copy code" />
                </div>
              </details>
            </>
          ) : <p className="text-sm text-muted">Registration is closed: set INVITE_CODE in the environment to open it.</p>}
        </section>
      )}
    </div>
  );
}
