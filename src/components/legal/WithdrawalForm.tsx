"use client";

import { useState } from "react";
import { WITHDRAWAL_STATEMENT } from "@/lib/legal";

/** Zwei Stufen nach § 356a BGB: Angaben eintragen, dann „Widerruf bestätigen“. */
export default function WithdrawalForm({ initialOrderNumber }: { initialOrderNumber: string }) {
  const [name, setName] = useState("");
  const [orderNumber, setOrderNumber] = useState(initialOrderNumber);
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"form" | "busy" | "done">("form");
  const [receivedAt, setReceivedAt] = useState("");
  const [error, setError] = useState<string | null>(null);

  const valid = name.trim().length >= 2 && orderNumber.trim().length >= 3 && /.+@.+\..+/.test(email);

  async function send() {
    setState("busy");
    setError(null);
    const res = await fetch("/api/widerruf", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, orderNumber, email }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error ?? "Das hat nicht geklappt. Bitte erneut versuchen oder per E-Mail widerrufen.");
      setState("form");
    } else {
      setReceivedAt(data.receivedAt);
      setState("done");
    }
  }

  if (state === "done")
    return (
      <div className="card space-y-2">
        <p className="font-semibold">✓ Ihr Widerruf ist am {receivedAt} Uhr bei uns eingegangen.</p>
        <p className="text-sm">Eine Eingangsbestätigung mit dem Inhalt Ihres Widerrufs haben wir an {email} gesendet.</p>
      </div>
    );

  return (
    <div className="card space-y-4">
      <label className="block">
        <span className="label">Ihr Name</span>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
      </label>
      <label className="block">
        <span className="label">Auftragsnummer (steht in Ihrer Bestellbestätigung, z. B. GA-2026-00001)</span>
        <input className="input" value={orderNumber} onChange={(e) => setOrderNumber(e.target.value)} />
      </label>
      <label className="block">
        <span className="label">E-Mail für die Eingangsbestätigung</span>
        <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
      </label>
      <p className="text-sm text-slate-600">
        {WITHDRAWAL_STATEMENT}
      </p>
      {error && <p className="rounded-sm bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <button type="button" className="btn-primary w-full" disabled={!valid || state === "busy"} onClick={send}>
        {state === "busy" ? "Einen Moment …" : "Widerruf bestätigen"}
      </button>
    </div>
  );
}
