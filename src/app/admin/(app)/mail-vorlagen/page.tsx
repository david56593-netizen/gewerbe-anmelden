import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Chip, PageHeader } from "@/components/admin/ui";
import { mailConfigured } from "@/lib/admin/mail";
import { requireAdmin } from "@/lib/admin/session";
import { LOGO_CID, LOGO_PNG_BASE64 } from "@/lib/mail/logo";
import { TEMPLATES } from "@/lib/mail/customer";

export const metadata: Metadata = { title: "E-Mail-Vorlagen" };

export default function Page(props: PageProps<"/admin/mail-vorlagen">) {
  return (
    <Suspense fallback={null}>
      <Preview {...props} />
    </Suspense>
  );
}

async function Preview({ searchParams }: PageProps<"/admin/mail-vorlagen">) {
  await connection();
  await requireAdmin();
  const sp = await searchParams;
  const id = typeof sp.v === "string" ? sp.v : TEMPLATES[0].id;
  const t = TEMPLATES.find((x) => x.id === id) ?? TEMPLATES[0];
  const mail = t.render();
  // Logo für die Vorschau direkt einbetten (in der echten Mail hängt es als Bild an).
  const html = mail.html.replace(`cid:${LOGO_CID}`, `data:image/png;base64,${LOGO_PNG_BASE64}`);
  return (
    <div className="space-y-5">
      <PageHeader title="E-Mail-Vorlagen" subtitle="Vorschau mit Beispieldaten. Texte stehen in src/lib/mail/customer.ts." />
      {!mailConfigured() && (
        <p className="rounded-sm border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          Testmodus: SMTP ist nicht eingerichtet. Mails werden nur im Auftragsverlauf vermerkt, aber nicht verschickt.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {TEMPLATES.map((x) => (
          <Chip key={x.id} href={`/admin/mail-vorlagen?v=${x.id}`} active={x.id === t.id} label={x.label} />
        ))}
      </div>
      <p className="text-sm"><span className="text-slate-500">Betreff:</span> <strong>{mail.subject}</strong></p>
      <iframe title={`Vorschau ${t.label}`} srcDoc={html} sandbox="" className="h-[900px] w-full rounded-sm border border-line bg-white" />
      <details className="text-sm">
        <summary className="cursor-pointer text-brand-500">Textfassung anzeigen</summary>
        <pre className="mt-2 whitespace-pre-wrap rounded-sm border border-line bg-white p-4">{mail.text}</pre>
      </details>
      <Link href="/admin" className="text-sm text-brand-500 underline">Zurück zum Dashboard</Link>
    </div>
  );
}
