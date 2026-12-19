// Defense in depth for dashboard server actions: proxy.ts already asks for the password on every
// dashboard page, but an action re-checks it so it stays closed even if a request slips past the proxy.
import { headers } from "next/headers";
import { authorized } from "@/lib/auth";

export async function requireDashboard() {
  if (!(await authorized((await headers()).get("authorization")))) throw new Error("Not authorised");
}
