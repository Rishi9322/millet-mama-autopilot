import Link from "next/link";
import type { Metadata } from "next";
import { LoginForm } from "../forms";

export const metadata: Metadata = { title: "Log in · Millet Mama Autopilot", robots: { index: false } };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const next = (await searchParams).next;
  return (
    <>
      <h1 className="mt-10 font-display text-4xl leading-tight font-extrabold text-deep">Log in</h1>
      <p className="mt-1 text-muted">Plan, approve and schedule Millet Mama&apos;s posts.</p>
      <LoginForm next={typeof next === "string" ? next : "/"} />
      <p className="mt-5 text-sm text-muted">
        New to the team? <Link href="/register" className="link">Create an account</Link>
      </p>
    </>
  );
}
