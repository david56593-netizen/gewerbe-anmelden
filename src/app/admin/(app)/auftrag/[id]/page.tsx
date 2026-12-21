import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AutoSubmitButton, CheckDispatchButton, ConfirmPaymentButton, DeleteIdButton, NoteForm, StatusForm, SubmittedForm } from "@/components/admin/OrderForms";
import { Panel, fmtDateTime } from "@/components/admin/ui";
import { GewerbeamtCard } from "@/components/admin/GewerbeamtCard";
import { CHANNEL_LABEL, PAYMENT_LABEL, PAYMENT_STATUS, STATUS, antragOf, formatEuro, logView, orderDetail, statusInfo } from "@/lib/admin/data";
import { findGewerbeamt } from "@/lib/admin/gewerbeamt";
import { requireAdmin } from "@/lib/admin/session";
import { VERSAND_KANAL_LABEL, amtName, amtVersand, pruefeLaufende, versandListe, wegeFuer } from "@/lib/einreichen";
import { KIND_LABEL, LEGAL_FORMS, REASON_LABEL, fmtDmy, type Antrag } from "@/lib/order-input";

export const metadata: Metadata = { title: "Auftrag" };

export default function Page(props: PageProps<"/admin/auftrag/[id]">) {
  return (
    <Suspense fallback={<p className="text-slate-500">Auftrag wird geladen …</p>}>
      <Detail {...props} />
    </Suspense>
  );
}

const FILE_LABEL: Record<string, string> = { ausweis: "Ausweiskopie", unterschrift: "Unterschrift" };
const ID_STATUS: Record<string, string> = { hochgeladen: "Kopie hochgeladen", beim_amt: "Kunde legt ihn selbst beim Amt vor", geloescht: "Kopie gelöscht" };
const linkBtn = "inline-flex items-center rounded-sm border border-brand-500 bg-white px-3 py-1.5 text-sm font-semibold text-brand-500 hover:bg-brand-50";

type Row = [string, string | undefined | null | false];

function Rows({ rows }: { rows: Row[] }) {
  const shown = rows.filter(([, v]) => v);
  return (
    <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[200px_1fr]">
      {shown.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-slate-500">{k}</dt>
          <dd className="whitespace-pre-line break-words">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

const adr = (d: Antrag, p: "w" | "b" | "h") => {
  const g = (k: string) => (d as Record<string, unknown>)[`${p}_${k}`] as string | undefined;
  return [[g("str"), g("nr")].filter(Boolean).join(" "), [g("plz"), g("ort")].filter(Boolean).join(" ")].filter(Boolean).join("\n");
};
const tel = (d: Antrag, p: "w" | "b" | "h") => {
  const r = d as Record<string, unknown>;
  return r[`${p}_tel`] ? `${r[`${p}_pre`] || "+49"} ${r[`${p}_tel`]}` : "";
};

async function Detail({ params }: PageProps<"/admin/auftrag/[id]">) {
  await connection();
  const admin = await requireAdmin();
  const { id } = await params;
  // Laufende Faxe zu diesem Auftrag zuerst beim Anbieter abfragen, damit der Stand aktuell ist.
  await pruefeLaufende(id).catch(() => null);
  const detail = await orderDetail(id);
  if (!detail) notFound();
  const { order: o, uploads, events, payments, invoice } = detail;
  const d = antragOf(o);
  if (d) await logView(o.id, admin.email, "Antragsdaten angesehen");
  const st = statusInfo(o.status);
  const firma = o.legalForm !== "einzel";
  const ausweis = uploads.find((u) => u.kind === "ausweis" && !u.deletedAt);
  const treffer = await findGewerbeamt(o.businessPostalCode, o.businessCity).catch(() => null);
  const vorschlag = treffer?.kandidaten[0]?.aemter.find((a) => a.rang === 1);
  const versand = await versandListe(o.id);
  const modus = amtVersand();
  const offen = (o.status === "eingegangen" || o.status === "bezahlt") && !o.submittedAt;
  const laeuft = versand.some((v) => v.status === "laeuft");
  const wege = vorschlag ? wegeFuer(vorschlag, modus === "aus" ? "an" : modus) : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/admin/auftraege" className="text-sm text-brand-500 underline">← Alle Aufträge</Link>
          <h1 className="mt-1 font-mono text-2xl font-bold text-brand-700">{o.orderNumber}</h1>
          <p className="text-sm text-slate-600">
            Eingegangen {fmtDateTime(o.createdAt)} · {formatEuro(o.priceCents)} · {o.paidAt ? `bezahlt am ${fmtDateTime(o.paidAt)}` : "Zahlung offen"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {d && (
            <a href={`/admin/gewa1/${o.id}`} target="_blank" rel="noopener" className={linkBtn}>GewA 1 als PDF</a>
          )}
          <span className={`rounded-sm px-3 py-1 text-sm font-semibold ${st.tone}`}>{st.label}</span>
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1fr_380px]">
        <div className="space-y-5">
          {!d && (
            <p className="rounded-sm border border-line bg-white p-4 text-sm text-slate-600">
              Die Antragsdaten wurden am {o.dataDeletedAt ? fmtDateTime(o.dataDeletedAt) : "–"} nach Ablauf der Löschfrist gelöscht. Übrig sind nur die Angaben für Liste und Buchhaltung.
            </p>
          )}

          <Panel title="Anmeldung">
            <Rows
              rows={[
                ["Anmeldung für", KIND_LABEL[o.kind]],
                ["Anlass", REASON_LABEL[o.reason]],
                ["Rechtsform", LEGAL_FORMS[o.legalForm]?.label ?? o.legalForm],
                ["Eingetragener Name", d?.regname],
                ["Register", d?.regnr],
                ["Zahl der Vertreter", d?.anzgf],
                ["Geschäftsbezeichnung", d?.fname],
                ["Öffentliche Hand beteiligt", d && { ja: "Ja", nein: "Nein", unb: "Nicht bekannt" }[d.oeff]],
              ]}
            />
          </Panel>

          <Panel title={firma ? "Geschäftsführer bzw. Gesellschafter" : "Betriebsinhaber"}>
            <Rows
              rows={[
                ["Name", `${o.firstName} ${o.lastName}`],
                ["Geschlecht", d && { m: "männlich", w: "weiblich", d: "divers", o: "ohne Angabe" }[d.gesch]],
                ["Geburtsname", d?.gebabw && d.gebname],
                ["Geburtsdatum", d && fmtDmy(d.gebT, d.gebM, d.gebJ)],
                ["Geburtsort", d?.gebort],
                ["Staatsangehörigkeit", d && (d.nat === "de" ? "deutsch" : d.natand)],
                ["E-Mail", o.email],
                ["Telefon", o.phone],
              ]}
            />
          </Panel>

          {d && (
            <Panel title="Adressen">
              <Rows
                rows={[
                  ["Wohnanschrift", adr(d, "w")],
                  ["Betriebsstätte", d.same ? "wie Wohnanschrift" : adr(d, "b")],
                  ["Telefon Betrieb", !d.same && tel(d, "b")],
                  ["E-Mail Betrieb", !d.same && d.b_mail],
                  ["Hauptniederlassung", adr(d, "h")],
                  ["Leitung vor Ort", [d.vertreter, d.v_tel, d.v_mail].filter(Boolean).join("\n")],
                  ["Bisherige Betriebsstätte", d.fadr],
                ]}
              />
            </Panel>
          )}

          <Panel title="Betrieb">
            <Rows
              rows={[
                ["Tätigkeit", o.activity],
                ["Beginn", o.startDate],
                ["Nebenerwerb", d && (d.neben === "ja" ? "Ja" : "Nein")],
                ["Art des Betriebs", d && { ind: "Industrie", hw: "Handwerk", handel: "Handel", sonst: "Sonstiges" }[d.art]],
                ["Beschäftigte", d && `Vollzeit ${d.vz || 0}, Teilzeit ${d.tz || 0}`],
                ["Früherer Inhaber", d?.frueher],
                ["Berufsgenossenschaft", d && (d.uvtnb ? "nicht bekannt" : d.uvt)],
                ["Unternehmensnummer", d && (d.unrnb ? "nicht bekannt" : d.unr)],
              ]}
            />
          </Panel>

          <Panel title="Unterlagen und Zustimmung">
            <div className="space-y-3 text-sm">
              <p>
                <span className="text-slate-500">Ausweis:</span> {ID_STATUS[o.idStatus] ?? o.idStatus}
              </p>
              <ul className="space-y-2">
                {uploads.map((u) => (
                  <li key={u.id} className="flex flex-wrap items-center gap-3">
                    <span className="w-32 text-slate-500">{FILE_LABEL[u.kind] ?? u.kind}</span>
                    {u.deletedAt ? (
                      <span className="text-slate-500">gelöscht am {fmtDateTime(u.deletedAt)}</span>
                    ) : (
                      <a href={`/admin/datei/${u.id}`} target="_blank" rel="noopener" className={linkBtn}>
                        Anzeigen ({Math.round(u.sizeBytes / 1024)} KB)
                      </a>
                    )}
                  </li>
                ))}
              </ul>
              <p className="text-xs text-slate-500">Jeder Abruf wird im Verlauf festgehalten.</p>
              {ausweis && <DeleteIdButton id={o.id} />}
              <p className="border-t border-line pt-3">
                <span className="text-slate-500">Zustimmung (AGB, sofortiger Beginn):</span> {fmtDateTime(o.consentAt)}
              </p>
            </div>
          </Panel>
        </div>

        <div className="space-y-5">
          <Panel
            title="Zuständiges Gewerbeamt"
            action={<Link href={`/admin/gewerbeaemter?plz=${encodeURIComponent(o.businessPostalCode)}&ort=${encodeURIComponent(o.businessCity)}`} className="text-sm text-brand-500 underline">Alle Treffer</Link>}
          >
            {!treffer || !treffer.kandidaten.length ? (
              <p className="text-sm text-slate-600">Für {o.businessPostalCode} {o.businessCity} ist im Verzeichnis nichts hinterlegt.</p>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-slate-500">
                  {o.businessPostalCode} {o.businessCity} → {treffer.kandidaten[0].gemeinde}
                  {treffer.kandidaten[0].bezirk ? `, Bezirk ${treffer.kandidaten[0].bezirk}` : ""}
                  {treffer.sicherheit === "eindeutig" ? "" : treffer.sicherheit === "wahrscheinlich" ? " (wahrscheinlich, PLZ ist geteilt)" : " (nicht eindeutig, bitte prüfen)"}
                </p>
                {vorschlag ? (
                  <GewerbeamtCard a={vorschlag} herkunft={vorschlag.herkunft} />
                ) : (
                  <p className="text-sm text-slate-600">Bitte über „Alle Treffer“ den Bezirk bzw. die Gemeinde wählen.</p>
                )}
              </div>
            )}
          </Panel>
          <Panel title="Versand ans Gewerbeamt">
            <p className="mb-3 text-xs text-slate-500">
              Reihenfolge: Fax, dann E-Mail, zuletzt Post. Modus:{" "}
              <b>{modus === "an" ? "echter Versand" : modus === "test" ? "Test (nichts geht an ein Amt)" : "automatisch aus, der Knopf sendet echt"}</b>
            </p>
            {versand.length > 0 ? (
              <ul className="mb-3 space-y-2 text-sm">
                {versand.map((v) => (
                  <li key={v.id} className="rounded-sm border border-line p-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold">
                        {VERSAND_KANAL_LABEL[v.kanal] ?? v.kanal}
                        {v.test ? " · Test" : ""}
                      </span>
                      <span className={v.status === "gesendet" ? "text-green-700" : v.status === "fehlgeschlagen" ? "text-red-700" : "text-amber-700"}>
                        {v.status === "gesendet" ? "✓ gesendet" : v.status === "fehlgeschlagen" ? "fehlgeschlagen" : "läuft …"}
                      </span>
                    </div>
                    <div className="text-slate-600">{v.amtName} · {v.empfaenger}</div>
                    <div className="text-xs text-slate-500">
                      {fmtDateTime(v.createdAt)}
                      {v.seiten ? ` · ${v.seiten} Seiten` : ""}
                      {v.externeId ? ` · Vorgang ${v.externeId}` : ""}
                      {v.anbieter !== "test" ? ` · ${v.anbieter}` : " · simuliert"}
                    </div>
                    {v.fehler && <div className="text-xs text-red-700">{v.fehler}</div>}
                    {v.hatProtokoll && (
                      <a href={`/admin/versand/${v.id}`} target="_blank" rel="noopener" className="text-xs text-brand-500 underline">Versandprotokoll (PDF)</a>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mb-3 text-sm text-slate-600">Noch kein Versand.</p>
            )}
            {laeuft && <CheckDispatchButton id={o.id} />}
            {offen && !laeuft && vorschlag && (
              <div className="space-y-2">
                <ul className="text-xs text-slate-600">
                  {wege.map((w) => (
                    <li key={w.kanal}>
                      {VERSAND_KANAL_LABEL[w.kanal]}: {w.grund ? <span className="text-slate-400">{w.grund}</span> : w.empfaenger}
                    </li>
                  ))}
                </ul>
                <AutoSubmitButton id={o.id} amtId={vorschlag.id} label={`Jetzt an ${amtName(vorschlag)} senden`} />
                {treffer?.sicherheit !== "eindeutig" && <p className="text-xs text-amber-700">Amt ist nicht eindeutig zugeordnet. Bitte vorher prüfen.</p>}
              </div>
            )}
          </Panel>
          <Panel title="Von Hand als eingereicht markieren">
            {o.submittedAt && (
              <p className="mb-3 rounded-sm bg-indigo-50 p-3 text-sm text-indigo-900">
                Eingereicht am {fmtDateTime(o.submittedAt)} bei {o.authorityName} per {CHANNEL_LABEL[o.submissionChannel ?? ""] ?? o.submissionChannel}.
              </p>
            )}
            <SubmittedForm
              id={o.id}
              authority={o.authorityName ?? (vorschlag ? [vorschlag.name, vorschlag.traeger && !vorschlag.name.includes(vorschlag.traeger.split(",")[0]) ? vorschlag.traeger : null].filter(Boolean).join(", ") : "")}
              channel={o.submissionChannel ?? (vorschlag && vorschlag.kanal !== "unbekannt" ? vorschlag.kanal : "")}
            />
          </Panel>
          <Panel title="Status">
            <StatusForm id={o.id} status={o.status} options={STATUS} />
          </Panel>
          <Panel title="Zahlung">
            <p className="mb-3 text-sm text-slate-600">
              {o.paidAt ? `Bezahlt am ${fmtDateTime(o.paidAt)}: ${formatEuro(o.priceCents)}.` : `Offen: ${formatEuro(o.priceCents)}.`}
            </p>
            {payments.length > 0 && (
              <ul className="mb-3 space-y-1 text-sm">
                {payments.map((p) => (
                  <li key={p.id} className="flex justify-between gap-3">
                    <span>{PAYMENT_LABEL[p.method ?? ""] ?? p.method} · {fmtDateTime(p.createdAt)}</span>
                    <span className={p.status === "bezahlt" ? "text-green-700" : p.status === "fehlgeschlagen" ? "text-red-700" : "text-amber-700"}>
                      {PAYMENT_STATUS[p.status] ?? p.status}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {invoice && (
              <p className="mb-3 text-sm">
                Rechnung{" "}
                <a href={`/admin/rechnung/${invoice.id}`} target="_blank" rel="noreferrer" className="font-mono text-brand-500 underline">{invoice.number}</a>
              </p>
            )}
            {!o.paidAt && (
              <>
                <p className="mb-2 text-xs text-slate-500">Bei Überweisung bestätigen, sobald das Geld da ist. Karte, PayPal und Lastschrift meldet Stripe selbst.</p>
                <ConfirmPaymentButton id={o.id} />
              </>
            )}
          </Panel>
          <Panel title="Interne Notiz">
            <NoteForm id={o.id} note={o.internalNote ?? ""} />
          </Panel>
          <Panel title="Verlauf">
            <ol className="space-y-3 text-sm">
              {events.map((e) => (
                <li key={e.id} className="border-l-2 border-brand-100 pl-3">
                  <div>{e.note ?? e.type}</div>
                  <div className="text-xs text-slate-500">
                    {fmtDateTime(e.createdAt)} · {e.actor ?? "Kunde/System"}
                  </div>
                </li>
              ))}
            </ol>
          </Panel>
        </div>
      </div>
    </div>
  );
}
