"use client";

import { useActionState } from "react";
import type { Gewerbeamt } from "@/db/schema";
import { updateGewerbeamt } from "@/lib/admin/gewerbeamt-actions";
import type { ActionState } from "@/lib/admin/order-actions";

const FIELDS: [keyof Gewerbeamt, string, string?][] = [
  ["name", "Bezeichnung"],
  ["email", "E-Mail", "email"],
  ["fax", "Fax"],
  ["telefon", "Telefon"],
  ["strasse", "Straße und Hausnummer"],
  ["plz", "PLZ"],
  ["ort", "Ort"],
  ["postPostfach", "Postfach"],
  ["postPlz", "PLZ Postfach"],
  ["postOrt", "Ort Postfach"],
  ["website", "Webseite"],
];

export function GewerbeamtForm({ a }: { a: Gewerbeamt }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(updateGewerbeamt, undefined);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="id" value={a.id} />
      <div className="grid gap-4 sm:grid-cols-2">
        {FIELDS.map(([k, label, type]) => (
          <div key={k} className={k === "name" ? "sm:col-span-2" : ""}>
            <label className="label" htmlFor={k}>{label}</label>
            <input id={k} name={k} type={type ?? "text"} defaultValue={(a[k] as string | null) ?? ""} className="input" required={k === "name"} />
          </div>
        ))}
      </div>
      <div>
        <label className="label" htmlFor="notiz">Notiz (z. B. „nimmt keine E-Mail an, nur Fax“)</label>
        <textarea id="notiz" name="notiz" defaultValue={a.notiz ?? ""} rows={3} className="input" maxLength={2000} />
      </div>
      <p className="text-xs text-slate-500">Beim Speichern wird der Eintrag als geprüft markiert. Spätere Datenimporte überschreiben ihn dann nicht mehr.</p>
      <button className="btn-primary !py-2" disabled={pending}>{pending ? "Speichert …" : "Speichern"}</button>
      {state?.error && <p className="text-sm text-red-700">{state.error}</p>}
      {state?.ok && <p className="text-sm text-green-700">✓ {state.ok}</p>}
    </form>
  );
}
