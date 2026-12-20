import Link from "next/link";
import type { Metadata } from "next";
import { RegisterForm } from "../forms";

export const metadata: Metadata = { title: "Create an account · Millet Mama Autopilot", robots: { index: false } };

export default function RegisterPage() {
  return (
    <>
      <h1 className="mt-10 font-display text-4xl leading-tight font-extrabold text-deep">Create an account</h1>
      <p className="mt-1 text-muted">For the Millet Mama team.</p>
      <RegisterForm />
      <p className="mt-5 text-sm text-muted">
        Already have an account? <Link href="/login" className="link">Log in</Link>
      </p>
    </>
  );
}
