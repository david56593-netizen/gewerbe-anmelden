"use client";

import { useState } from "react";
import type { PaymentMethodId } from "@/lib/payment";

type Method = { id: PaymentMethodId; title: string; subtitle: string; note: string };

const ICONS: Record<PaymentMethodId, React.ReactNode> = {
  karte: <path d="M3 6h18v12H3zM3 10h18" />,
  paypal: <path d="M7 20l2-14h6a4 4 0 0 1 0 8h-4l-1 6M5 17l2-13" />,
  sepa: <path d="M4 10h16M6 10v7M10 10v7M14 10v7M18 10v7M3 20h18M12 3l9 5H3z" />,
  ueberweisung: <path d="M6 3h9l4 4v14H6zM9 12h7M9 16h7M9 8h4" />,
};

export default function PaymentForm({ token, total, methods }: { token: string; total: string; methods: readonly Method[] }) {
  const [method, setMethod] = useState<PaymentMethodId>("karte");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const current = methods.find((m) => m.id === method)!;

  async function pay() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/zahlung", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, method }),
      });
      const data = await res.json();
      if (!res.ok || !data.redirectUrl) throw new Error(data.error ?? "Die Zahlung konnte nicht gestartet werden.");
      window.location.href = data.redirectUrl;
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="card">
      <h2 className="legend">Zahlungsart wählen</h2>
      <div role="radiogroup" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {methods.map((m) => {
          const on = m.id === method;
          return (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setMethod(m.id)}
              className={`relative flex flex-col items-center rounded-sm border-2 px-2 py-4 text-center transition ${on ? "border-brand-500 bg-brand-50" : "border-line hover:border-slate-400"}`}
            >
              {on && <span className="absolute right-1.5 top-1.5 grid h-5 w-5 place-items-center rounded-full bg-brand-500 text-xs text-white">✓</span>}
              <span className={`grid h-11 w-11 place-items-center rounded-full ${on ? "bg-brand-500 text-white" : "bg-slate-100 text-slate-600"}`}>
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
                  {ICONS[m.id]}
                </svg>
              </span>
              <span className="mt-2 font-semibold">{m.title}</span>
              <span className="text-xs text-slate-600">{m.subtitle}</span>
            </button>
          );
        })}
      </div>
      <p className="mt-4 text-sm text-slate-700">{current.note}</p>
      {error && <p className="mt-4 rounded-sm bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <button type="button" className="btn-order mt-5 w-full" disabled={busy} onClick={pay}>
        <span aria-hidden>🔒</span>
        {busy ? "Einen Moment …" : method === "ueberweisung" ? `Per Überweisung bezahlen (${total})` : `Jetzt ${total} bezahlen`}
      </button>
    </div>
  );
}
