// Defense in depth for dashboard server actions: proxy.ts already sends logged-out visitors to /login,
// but an action re-checks the session, and that the account still exists, so a removed teammate can't
// change anything even while their cookie is still valid.
import { cookies } from "next/headers";
import { COOKIE, authOn, readSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { isActive } from "@/lib/users";

export async function currentUser() {
  return readSession((await cookies()).get(COOKIE)?.value);
}

/** The logged-in user, or "founder" when auth is off (local development). Throws when not allowed. */
export async function requireDashboard() {
  if (!authOn()) return "founder";
  const user = await currentUser();
  if (!user || !(await isActive(await getDb(), user))) throw new Error("Not authorised");
  return user;
}

export async function requireFounder() {
  if ((await requireDashboard()) !== "founder") throw new Error("Only the founder can do this");
}
