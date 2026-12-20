"use client";
// The two auth forms. useActionState keeps what was typed (except passwords) when a try fails.
import { useActionState } from "react";
import { SubmitButton } from "@/app/client";
import { loginAction, registerAction } from "@/app/auth-actions";

const field = "flex flex-col gap-1 text-sm font-medium";

function FormError({ text }: { text?: string }) {
  return text ? <p role="alert" className="text-sm font-medium text-ragi">{text}</p> : null;
}

export function LoginForm({ next }: { next: string }) {
  const [state, action] = useActionState(loginAction, null);
  return (
    <form action={action} className="card mt-6 flex flex-col gap-4 p-5 md:p-6">
      <input type="hidden" name="next" value={next} />
      <label className={field}>
        Email or username
        <input name="id" type="text" autoComplete="username" required defaultValue={state?.id} key={state?.id} className="font-normal" />
      </label>
      <label className={field}>
        Password
        <input name="password" type="password" autoComplete="current-password" required className="font-normal" />
      </label>
      <FormError text={state?.error} />
      <SubmitButton pending="Logging in...">Log in</SubmitButton>
    </form>
  );
}

export function RegisterForm() {
  const [state, action] = useActionState(registerAction, null);
  const k = `${state?.name}|${state?.email}`;
  return (
    <form action={action} className="card mt-6 flex flex-col gap-4 p-5 md:p-6">
      <label className={field}>
        Name
        <input name="name" autoComplete="name" required maxLength={60} defaultValue={state?.name} key={"n" + k} className="font-normal" />
      </label>
      <label className={field}>
        Email
        <input name="email" type="email" autoComplete="email" required defaultValue={state?.email} key={"e" + k} className="font-normal" />
      </label>
      <label className={field}>
        Password
        <input name="password" type="password" autoComplete="new-password" required minLength={10} className="font-normal" />
        <span className="font-normal text-muted">At least 10 characters.</span>
      </label>
      <label className={field}>
        Team invite code
        <input name="invite" autoComplete="off" required className="font-normal" />
        <span className="font-normal text-muted">The founder shares this with the team.</span>
      </label>
      <FormError text={state?.error} />
      <SubmitButton pending="Creating your account...">Create account</SubmitButton>
    </form>
  );
}
