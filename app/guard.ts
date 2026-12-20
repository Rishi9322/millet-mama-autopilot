// Defense in depth for dashboard server actions: proxy.ts already sends logged-out visitors to /login,
// but an action re-checks the session so it stays closed even if a request slips past the proxy.
import { cookies } from "next/headers";
import { COOKIE, authOn, readSession } from "@/lib/auth";

export async function currentUser() {
  return readSession((await cookies()).get(COOKIE)?.value);
}

export async function requireDashboard() {
  if (authOn() && !(await currentUser())) throw new Error("Not authorised");
}
