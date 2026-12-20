"use server";
// Log in, register and log out. Next checks the Origin of every server-action POST (CSRF); the limits
// below stop password guessing (10 tries per IP per 10 minutes) and bulk sign-ups.
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import { COOKIE, SESSION_MS, makeSession } from "@/lib/auth";
import { login, register } from "@/lib/users";
import { ipFrom, rateLimit } from "@/lib/rate-limit";

const allowLogin = rateLimit({ max: 10, windowMs: 10 * 60_000 });
const allowRegister = rateLimit({ max: 5, windowMs: 10 * 60_000 });
const SLOW = "Too many tries. Wait 10 minutes and try again.";

export type AuthState = { error: string; id?: string; name?: string; email?: string } | null;

const str = (f: FormData, k: string) => String(f.get(k) ?? "");
// Only same-site paths: "//evil.example" or "/\evil.example" would leave the site.
const safeNext = (n: string) => (n.startsWith("/") && !n.startsWith("//") && !n.startsWith("/\\") ? n : "/");

async function startSession(user: string) {
  (await cookies()).set(COOKIE, await makeSession(user), {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: SESSION_MS / 1000,
  });
}

export async function loginAction(_prev: AuthState, form: FormData): Promise<AuthState> {
  const id = str(form, "id");
  if (!allowLogin(ipFrom(await headers()))) return { error: SLOW, id };
  const user = await login(await getDb(), id, str(form, "password"));
  if (!user) return { error: "That email or password is not right.", id };
  await startSession(user);
  redirect(safeNext(str(form, "next")));
}

export async function registerAction(_prev: AuthState, form: FormData): Promise<AuthState> {
  const name = str(form, "name"), email = str(form, "email");
  if (!allowRegister(ipFrom(await headers()))) return { error: SLOW, name, email };
  const r = await register(await getDb(), { name, email, password: str(form, "password"), invite: str(form, "invite") });
  if (!r.ok) return { error: r.error, name, email };
  await startSession(r.user);
  redirect("/");
}

export async function logoutAction() {
  (await cookies()).delete(COOKIE);
  redirect("/login");
}
