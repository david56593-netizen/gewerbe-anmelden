import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import PaymentForm from "@/components/payment/PaymentForm";
import Steps from "@/components/payment/Steps";
import { formatEuro } from "@/lib/admin/data";
import { KIND_LABEL, LEGAL_FORMS } from "@/lib/order-input";
import { orderByToken } from "@/lib/orders";
import { methodsOffered } from "@/lib/payment";

export const metadata: Metadata = { title: "Zahlung – gewerbe-anmelden.online", robots: { index: false, follow: false } };

export default function Page(props: PageProps<"/auftrag/[token]/bezahlen">) {
  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <div className="mx-auto max-w-3xl">
        <Steps current={1} />
      </div>
      <Suspense fallback={<p className="mt-10 text-center text-slate-500">Auftrag wird geladen …</p>}>
        <Payment {...props} />
      </Suspense>
    </div>
  );
}

async function Payment({ params, searchParams }: PageProps<"/auftrag/[token]/bezahlen">) {
  await connection();
  const { token } = await params;
  const sp = await searchParams;
  const order = await orderByToken(token);
  if (!order) notFound();
  if (order.paidAt || order.status === "storniert" || order.status === "abgelehnt") redirect(`/bestellung/danke?t=${token}`);
  const total = formatEuro(order.priceCents);

  return (
    <div className="mt-8 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
      <div>
        <div className="mb-5 flex items-start gap-3 rounded-sm border border-green-200 bg-green-50 p-4">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-green-700 text-white">✓</span>
          <div>
            <h1 className="text-xl font-bold text-green-900">Ihr Auftrag ist eingegangen</h1>
            <p className="mt-1 text-sm text-green-900">
              Vielen Dank. Ihre Gewerbeanmeldung ist bei uns angekommen. Bitte schließen Sie jetzt die Zahlung über{" "}
              <strong>{total}</strong> ab. Das dauert weniger als eine Minute.
            </p>
          </div>
        </div>
        <h2 className="mb-3 text-2xl font-bold text-brand-700">Jetzt bezahlen</h2>
        {sp.abgebrochen === "1" && (
          <p className="mb-4 rounded-sm bg-amber-50 p-3 text-sm text-amber-900">
            Die Zahlung wurde nicht abgeschlossen. Bitte versuchen Sie es erneut oder wählen Sie eine andere Zahlungsart.
          </p>
        )}
        <PaymentForm token={token} total={total} methods={methodsOffered()} />
        <div className="card mt-4 text-center text-sm text-slate-600">
          <p className="font-semibold text-slate-700">Sichere Zahlungsabwicklung</p>
          <p className="mt-2 flex flex-wrap justify-center gap-x-6 gap-y-1">
            <span>🔒 SSL-verschlüsselt</span>
            <span>✓ Zahlung über Stripe</span>
            <span>✓ Daten in der EU</span>
          </p>
        </div>
      </div>

      <aside>
        <div className="card text-sm">
          <h2 className="legend">Auftragsdetails</h2>
          <Block title="Auftrag">
            <Line label="Nummer" value={<span className="font-mono">{order.orderNumber}</span>} />
            <Line label="Leistung" value="Gewerbeanmeldung (GewA 1)" />
            <Line label="Anmeldung für" value={KIND_LABEL[order.kind] ?? ""} />
            <Line label="Rechtsform" value={LEGAL_FORMS[order.legalForm]?.label ?? ""} />
          </Block>
          <Block title="Betrieb">
            <p>{order.company ?? ""}</p>
            <p>{order.businessPostalCode} {order.businessCity}</p>
            <p className="text-slate-600">{order.activity}</p>
          </Block>
          <Block title="Betriebsinhaber/in">
            <p className="font-semibold">{order.firstName} {order.lastName}</p>
            <p className="text-slate-600">{order.email}</p>
          </Block>
          <Block title="Ausweis">
            <p>{order.idStatus === "hochgeladen" ? "✓ hochgeladen" : "legen Sie selbst beim Amt vor"}</p>
          </Block>
          <div className="space-y-1">
            <Line label="Zahlungsstatus" value={<span className="rounded-sm bg-amber-100 px-2 py-0.5 text-amber-900">offen</span>} />
            <Line label="Servicegebühr inkl. 19 % USt." value={total} />
            <Line label="Gebühr des Gewerbeamts" value="erhebt das Amt gesondert" />
            <div className="flex justify-between border-t border-line pt-2 text-base font-bold">
              <span>Zu zahlen</span>
              <span>{total}</span>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-4 space-y-1 border-b border-line pb-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</p>
      {children}
    </div>
  );
}

function Line({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4">
      <span className="text-slate-500">{label}</span>
      <span className="text-right">{value}</span>
    </div>
  );
}
