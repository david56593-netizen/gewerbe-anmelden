import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import Steps from "@/components/payment/Steps";
import { formatEuro } from "@/lib/admin/data";
import { orderByToken } from "@/lib/orders";
import { bank } from "@/lib/payment";

export const metadata: Metadata = { title: "Vielen Dank – gewerbe-anmelden.online", robots: { index: false, follow: false } };

export default function Page(props: PageProps<"/bestellung/danke">) {
  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <Steps current={2} />
      <Suspense>
        <Thanks {...props} />
      </Suspense>
    </div>
  );
}

async function Thanks({ searchParams }: PageProps<"/bestellung/danke">) {
  await connection();
  const sp = await searchParams;
  const token = typeof sp.t === "string" ? sp.t : "";
  const order = await orderByToken(token).catch(() => null);
  const transfer = sp.zahlung === "ueberweisung" && !order?.paidAt;
  const b = bank();

  return (
    <div className="py-8 text-center">
      <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-brand-100 text-2xl text-brand-700">✓</div>
      <h1 className="mt-4 text-3xl font-bold">Vielen Dank für Ihren Auftrag</h1>
      {order && <p className="mt-2 text-slate-600">Ihre Auftragsnummer: <strong className="font-mono">{order.orderNumber}</strong></p>}

      {transfer && order && (
        <div className="card mt-6 text-left text-sm">
          <h2 className="legend">Bitte überweisen Sie {formatEuro(order.priceCents)}</h2>
          <dl className="grid grid-cols-[9rem_1fr] gap-y-1">
            <dt className="text-slate-500">Empfänger</dt><dd>{b.holder}</dd>
            <dt className="text-slate-500">IBAN</dt><dd className="font-mono">{b.iban}</dd>
            {b.bic && (<><dt className="text-slate-500">BIC</dt><dd className="font-mono">{b.bic}</dd></>)}
            <dt className="text-slate-500">Verwendungszweck</dt><dd className="font-mono">{order.orderNumber}</dd>
          </dl>
          <p className="mt-3 text-slate-600">Bitte überweisen Sie den Betrag zeitnah. Ihr Auftrag wird bereits bearbeitet.</p>
        </div>
      )}

      <p className="mt-6 text-slate-600">
        Wir prüfen Ihre Angaben und reichen die Gewerbeanmeldung beim zuständigen Gewerbeamt ein. Die Gewerbeanmeldung
        (Gewerbeschein) und den Gebührenbescheid schickt Ihnen das Amt direkt.
      </p>
      {sp.test === "1" && (
        <p className="mt-4 rounded-sm bg-amber-50 p-3 text-sm text-amber-800">Testmodus: Stripe ist nicht eingerichtet, es wurde nichts bezahlt.</p>
      )}
      <Link href="/" className="btn-secondary mt-8">Zur Startseite</Link>
    </div>
  );
}
