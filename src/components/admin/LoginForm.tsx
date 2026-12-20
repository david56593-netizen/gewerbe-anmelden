"use client";

import { useActionState } from "react";
import { login } from "@/lib/admin/auth-actions";

export default function LoginForm() {
  const [state, action, pending] = useActionState(login, undefined);
  return (
    <form action={action} className="card space-y-4">
      <div>
        <label className="label" htmlFor="email">E-Mail</label>
        <input id="email" name="email" type="email" autoComplete="username" required className="input" key={state?.email} defaultValue={state?.email} />
      </div>
      <div>
        <label className="label" htmlFor="password">Passwort</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required className="input" />
      </div>
      {state?.error && <p className="rounded-sm bg-red-50 p-3 text-sm text-red-800">{state.error}</p>}
      <button className="btn-primary w-full" disabled={pending}>
        {pending ? "Wird geprüft …" : "Anmelden"}
      </button>
    </form>
  );
}
