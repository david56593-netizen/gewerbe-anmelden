"use client";

import Link from "next/link";
import { useActionState } from "react";
import { setupAccount, type SetupState } from "@/lib/admin/auth-actions";

export default function SetupForm() {
  const [state, action, pending] = useActionState<SetupState, FormData>(setupAccount, { step: "start" });

  if (state.step === "fertig") {
    return (
      <div className="card space-y-3">
        <p className="font-semibold text-green-800">✓ Der Zugang ist angelegt.</p>
        <p className="text-sm text-slate-600">
          Wenn alle Zugänge eingerichtet sind: <code>ADMIN_SETUP_TOKEN</code> in Vercel löschen, dann ist diese Seite abgeschaltet.
        </p>
        <Link href="/admin/anmelden" className="btn-primary">Zur Anmeldung</Link>
      </div>
    );
  }

  return (
    <form action={action} className="card space-y-4">
            <div>
        <label className="label" htmlFor="token">Einrichtungs-Code</label>
        <input id="token" name="token" type="password" required className="input" autoComplete="off" />
      </div>
      <div>
        <label className="label" htmlFor="name">Name</label>
        <input id="name" name="name" required className="input" autoComplete="name" />
      </div>
      <div>
        <label className="label" htmlFor="email">E-Mail (zum Anmelden)</label>
        <input id="email" name="email" type="email" required className="input" autoComplete="username" />
      </div>
      <div>
        <label className="label" htmlFor="password">Passwort (mindestens 12 Zeichen)</label>
        <input id="password" name="password" type="password" minLength={12} required className="input" autoComplete="new-password" />
      </div>
      <div>
        <label className="label" htmlFor="password2">Passwort wiederholen</label>
        <input id="password2" name="password2" type="password" minLength={12} required className="input" autoComplete="new-password" />
      </div>
      {state.error && <p className="rounded-sm bg-red-50 p-3 text-sm text-red-800">{state.error}</p>}
      <button className="btn-primary w-full" disabled={pending}>{pending ? "Bitte warten …" : "Zugang anlegen"}</button>
    </form>
  );
}
