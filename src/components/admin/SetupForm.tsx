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

  if (state.step === "code") {
    return (
      <form action={action} className="card space-y-4">
        <input type="hidden" name="token" value={state.token} />
        <p className="font-semibold">Schritt 2: Bestätigungs-App verbinden</p>
        <p className="text-sm text-slate-600">
          Öffnen Sie die App, wählen Sie „Konto hinzufügen“ und scannen Sie diesen Code. Geben Sie dann den 6-stelligen Code ein,
          den die App anzeigt.
        </p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={state.qr} alt="QR-Code für die Bestätigungs-App" width={220} height={220} className="mx-auto" />
        <p className="text-center text-xs text-slate-500">
          Scannen nicht möglich? Schlüssel von Hand eingeben:
          <br />
          <code className="select-all break-all text-sm text-slate-800">{state.secret.replace(/(.{4})/g, "$1 ").trim()}</code>
        </p>
        <div>
          <label className="label" htmlFor="code">Code aus der App</label>
          <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required className="input tracking-widest" />
        </div>
        {state.error && <p className="rounded-sm bg-red-50 p-3 text-sm text-red-800">{state.error}</p>}
        <button className="btn-primary w-full" disabled={pending}>{pending ? "Wird geprüft …" : "Zugang anlegen"}</button>
      </form>
    );
  }

  return (
    <form action={action} className="card space-y-4">
      <p className="font-semibold">Schritt 1: Zugangsdaten</p>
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
      <button className="btn-primary w-full" disabled={pending}>{pending ? "Bitte warten …" : "Weiter"}</button>
    </form>
  );
}
