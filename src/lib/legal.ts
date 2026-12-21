import { site, siteUrl, supportEmail } from "./site";

/**
 * Rechtstexte (Impressum-Angaben, AGB, Widerruf, Datenschutz). ENTWURF – vor dem Start anwaltlich prüfen lassen.
 * Aufbau wie beim Grundbuchportal. Grundlagen: § 356 Abs. 4 BGB (Erlöschen bei Dienstleistungen), § 356a BGB
 * (Widerrufsfunktion), Anlage 1 und 2 zu Art. 246a EGBGB (Muster-Widerrufsbelehrung und -formular).
 * Leere Firmenangaben in src/lib/site.ts erscheinen als [Platzhalter in eckigen Klammern].
 */

/** Stand der AGB und der Datenschutzerklärung. Bei Änderungen am Text mitpflegen. */
export const TERMS_VERSION = "20.12.2026";
export const PRIVACY_VERSION = "20.12.2026";

/** Pfad der Online-Widerrufsfunktion (§ 356a BGB). */
export const WITHDRAWAL_PATH = "/widerruf/erklaeren";

/** Erklärung im Online-Widerruf (Formular, Eingangsbestätigung und Meldung ans Team). */
export const WITHDRAWAL_STATEMENT = "Hiermit widerrufe ich den oben genannten Vertrag über die Erstellung und Einreichung meiner Gewerbeanmeldung.";

/** Wortlaut der Checkbox „sofort beginnen“ aus dem Antrag (index.html, Feld wid). */
export const WAIVER_TEXT =
  "Ich möchte, dass Sie sofort beginnen. Mir ist bekannt, dass mein Widerrufsrecht erlischt, sobald der Auftrag vollständig ausgeführt ist (§ 356 Abs. 4 BGB).";

/** Löschfristen wie im täglichen Job /api/cron/loeschen (in Vercel änderbar). */
export const DELETE_DAYS = {
  ausweis: Number(process.env.AUSWEIS_LOESCHEN_TAGE) || 30,
  antrag: Number(process.env.ANTRAG_LOESCHEN_TAGE) || 180,
};

/** Wert oder sichtbarer Platzhalter. */
export const ph = (value: string, label: string) => value.trim() || `[${label}]`;

export function anbieterZeilen() {
  const a = site.postalAddress;
  return [
    ph(site.company, "Firmenname und Rechtsform"),
    ph(a.street, "Straße und Hausnummer"),
    ...([a.postalCode, a.city].filter(Boolean).length ? [[a.postalCode, a.city].filter(Boolean).join(" ")] : []),
    ...(a.country ? [a.country] : []),
    ...(site.phone ? [`Telefon: ${site.phone}`] : []),
    `E-Mail: ${supportEmail()}`,
  ];
}

const anbieter = () => anbieterZeilen().join(", ");

/** Widerrufsbelehrung als Absätze (Seite /widerruf und Bestellbestätigung). Wortlaut nach Anlage 1 EGBGB. */
export function widerrufsbelehrung(): { title?: string; text: string }[] {
  return [
    {
      title: "Widerrufsrecht",
      text: "Sie haben das Recht, binnen vierzehn Tagen ohne Angabe von Gründen diesen Vertrag zu widerrufen. Die Widerrufsfrist beträgt vierzehn Tage ab dem Tag des Vertragsabschlusses.",
    },
    {
      text:
        `Um Ihr Widerrufsrecht auszuüben, müssen Sie uns (${anbieter()}) mittels einer eindeutigen Erklärung (z. B. ein mit der Post versandter Brief oder eine E-Mail) über Ihren Entschluss, diesen Vertrag zu widerrufen, informieren. ` +
        "Sie können dafür das beigefügte Muster-Widerrufsformular verwenden, das jedoch nicht vorgeschrieben ist.",
    },
    {
      text:
        `Sie können Ihr Widerrufsrecht auch online unter ${siteUrl()}${WITHDRAWAL_PATH} über die Schaltfläche „Widerruf bestätigen“ ausüben. ` +
        "Wenn Sie diese Online-Funktion nutzen, übermitteln wir Ihnen unverzüglich auf einem dauerhaften Datenträger (z. B. per E-Mail) eine Bestätigung über den Eingang Ihres Widerrufs mit dessen Inhalt sowie Datum und Uhrzeit des Eingangs.",
    },
    {
      text: "Zur Wahrung der Widerrufsfrist reicht es aus, dass Sie die Mitteilung über die Ausübung des Widerrufsrechts vor Ablauf der Widerrufsfrist absenden.",
    },
    {
      title: "Folgen des Widerrufs",
      text:
        "Wenn Sie diesen Vertrag widerrufen, haben wir Ihnen alle Zahlungen, die wir von Ihnen erhalten haben, unverzüglich und spätestens binnen vierzehn Tagen ab dem Tag zurückzuzahlen, an dem die Mitteilung über Ihren Widerruf dieses Vertrags bei uns eingegangen ist. " +
        "Für diese Rückzahlung verwenden wir dasselbe Zahlungsmittel, das Sie bei der ursprünglichen Transaktion eingesetzt haben, es sei denn, mit Ihnen wurde ausdrücklich etwas anderes vereinbart; in keinem Fall werden Ihnen wegen dieser Rückzahlung Entgelte berechnet.",
    },
    {
      text:
        "Haben Sie verlangt, dass die Dienstleistungen während der Widerrufsfrist beginnen soll, so haben Sie uns einen angemessenen Betrag zu zahlen, der dem Anteil der bis zu dem Zeitpunkt, zu dem Sie uns von der Ausübung des Widerrufsrechts hinsichtlich dieses Vertrags unterrichten, bereits erbrachten Dienstleistungen im Vergleich zum Gesamtumfang der im Vertrag vorgesehenen Dienstleistungen entspricht.",
    },
    {
      title: "Erlöschen des Widerrufsrechts",
      text:
        "Das Widerrufsrecht erlischt, wenn wir die Dienstleistung vollständig erbracht haben und mit der Ausführung erst begonnen haben, nachdem Sie dazu Ihre ausdrückliche Zustimmung gegeben und gleichzeitig Ihre Kenntnis davon bestätigt haben, dass Sie Ihr Widerrufsrecht bei vollständiger Vertragserfüllung durch uns verlieren. " +
        "Vollständig erbracht ist unsere Dienstleistung, sobald wir Ihre Gewerbeanmeldung beim zuständigen Gewerbeamt eingereicht haben.",
    },
  ];
}

/** Muster-Widerrufsformular nach Anlage 2 EGBGB. */
export function musterWiderrufsformular() {
  return [
    "(Wenn Sie den Vertrag widerrufen wollen, dann füllen Sie bitte dieses Formular aus und senden Sie es zurück.)",
    `An: ${anbieter()}`,
    "Hiermit widerrufe(n) ich/wir (*) den von mir/uns (*) abgeschlossenen Vertrag über die Erbringung der folgenden Dienstleistung (*): …",
    "Bestellt am (*): …",
    "Auftragsnummer: …",
    "Name des/der Verbraucher(s): …",
    "Anschrift des/der Verbraucher(s): …",
    "Unterschrift des/der Verbraucher(s) (nur bei Mitteilung auf Papier): …",
    "Datum: …",
    "(*) Unzutreffendes streichen.",
  ];
}

export type Section = { title: string; paragraphs: string[] };

/** Allgemeine Geschäftsbedingungen (Seite /agb). */
export function agb(): Section[] {
  const firma = ph(site.company, "Firmenname und Rechtsform");
  return [
    {
      title: "§ 1 Geltungsbereich und Anbieter",
      paragraphs: [
        `Diese Allgemeinen Geschäftsbedingungen gelten für alle Aufträge, die über die Website ${site.name} erteilt werden. Anbieter und Ihr Vertragspartner ist: ${anbieter()}.`,
        "Abweichende Bedingungen des Kunden gelten nicht, es sei denn, wir stimmen ihnen ausdrücklich schriftlich zu.",
        "Verbraucher ist jede natürliche Person, die den Auftrag zu Zwecken abschließt, die überwiegend weder ihrer gewerblichen noch ihrer selbständigen beruflichen Tätigkeit zugerechnet werden können (§ 13 BGB). Unternehmer ist jede Person, die bei Abschluss des Vertrags in Ausübung ihrer gewerblichen oder selbständigen beruflichen Tätigkeit handelt (§ 14 BGB). Wer ein Gewerbe erst anmeldet, um es aufzunehmen, gilt dabei in der Regel noch als Verbraucher.",
      ],
    },
    {
      title: "§ 2 Wer wir sind – keine Behörde",
      paragraphs: [
        `${site.name} ist ein privater Dienstleister und keine Behörde. Wir sind kein Gewerbeamt und handeln nicht in dessen Auftrag. Über die Gewerbeanzeige entscheidet allein das zuständige Gewerbeamt der Gemeinde.`,
        "Sie können Ihr Gewerbe auch selbst und ohne unsere Servicegebühr beim zuständigen Gewerbeamt anmelden, vielerorts auch online über das Serviceportal Ihrer Gemeinde.",
      ],
    },
    {
      title: "§ 3 Unsere Leistung",
      paragraphs: [
        "Wir erbringen folgende Dienstleistung: Wir übertragen Ihre Angaben in den amtlichen Vordruck der Gewerbeanzeige (Anlage 1 zur Gewerbeanzeigeverordnung, „GewA 1“), prüfen sie auf Vollständigkeit und offensichtliche Fehler, ermitteln das zuständige Gewerbeamt und reichen die Gewerbeanzeige dort ein. Wir senden sie per Fax, wenn das Amt eine Faxnummer hat. Klappt das nicht, senden wir sie per E-Mail und, wenn auch das nicht möglich ist, per Post. Jeden Versand halten wir in einem Versandprotokoll fest.",
        "Die Gewerbeanzeige ist Ihre eigene Anzeige: Sie wird in Ihrem Namen erstattet, enthält Ihre Angaben und trägt die Unterschrift, die Sie bei der Bestellung geleistet haben. Wir übermitteln Ihr Schreiben und treten gegenüber dem Amt nicht als Ihr Vertreter auf.",
        "Mit der Einreichung beim zuständigen Gewerbeamt ist unsere Leistung vollständig erbracht. Wir informieren Sie per E-Mail darüber, wann und auf welchem Weg wir eingereicht haben.",
        "Nicht zu unserer Leistung gehören: die Entscheidung und die Bestätigung des Gewerbeamts (Empfangsbescheinigung nach § 15 GewO, „Gewerbeschein“); die Bearbeitungsdauer beim Amt; behördliche Erlaubnisse, Genehmigungen und Eintragungen (z. B. nach § 34c GewO, Handwerksrolle, Handelsregister); der Fragebogen zur steuerlichen Erfassung beim Finanzamt; eine Rechts-, Steuer- oder Gründungsberatung. Das Amt schickt seine Bestätigung und seinen Gebührenbescheid direkt an Sie.",
      ],
    },
    {
      title: "§ 4 Vertragsschluss",
      paragraphs: [
        "Die Darstellung unserer Leistung auf der Website ist kein verbindliches Angebot. Mit dem Klick auf „Kostenpflichtig bestellen“ geben Sie ein verbindliches Angebot zum Abschluss eines Vertrags ab. Vor dem Absenden können Sie Ihre Angaben in der Zusammenfassung prüfen und jederzeit korrigieren.",
        "Der Vertrag kommt zustande, wenn wir Ihren Auftrag per E-Mail bestätigen (Bestellbestätigung). Die Bestellbestätigung enthält die wesentlichen Angaben zum Auftrag, Ihre Erklärung zum sofortigen Beginn, die Widerrufsbelehrung und den Hinweis auf diese AGB.",
        "Vertragssprache ist Deutsch. Wir speichern den Vertragstext (Ihre Angaben und die Gewerbeanzeige) für die Dauer der Bearbeitung. Diese AGB können Sie jederzeit auf dieser Seite abrufen und ausdrucken.",
      ],
    },
    {
      title: "§ 5 Ihre Angaben und Ihre Mitwirkung",
      paragraphs: [
        "Sie sind verpflichtet, Ihre Angaben vollständig und wahrheitsgemäß zu machen. Wer eine Gewerbeanzeige nicht richtig oder nicht vollständig erstattet, handelt ordnungswidrig (§ 146 Abs. 2 Nr. 2 GewO). Für die Richtigkeit Ihrer Angaben sind Sie verantwortlich.",
        "Eine Kopie Ihres Ausweises können Sie bei der Bestellung hochladen. Sie können den Ausweis stattdessen auch selbst beim Amt vorlegen, wenn es ihn verlangt. Fordert das Amt weitere Nachweise oder Erlaubnisse an, reichen Sie diese selbst beim Amt ein oder senden sie uns zur Weiterleitung.",
        "Lehnt das Amt die Anzeige ab oder fordert es weitere Angaben, berührt das unseren Anspruch auf die Vergütung nicht, da unsere Leistung mit der Einreichung erbracht ist. Beruht die Ablehnung auf einem Fehler, den wir bei der Übertragung Ihrer Angaben gemacht haben, reichen wir die Anzeige kostenlos berichtigt erneut ein. Ihre gesetzlichen Rechte bleiben unberührt.",
      ],
    },
    {
      title: "§ 6 Preise, Gebühr des Gewerbeamts und Zahlung",
      paragraphs: [
        "Es gelten die bei der Bestellung angezeigten Preise. Alle Preise sind Endpreise. Umsatzsteuer wird nicht gesondert ausgewiesen.",
        "Unser Preis ist ausschließlich die Vergütung für unsere Leistung nach § 3. Die Gebühr des Gewerbeamts ist nicht enthalten und wird von uns weder eingezogen noch verauslagt. Das Amt erhebt sie nach seiner Gebührensatzung direkt bei Ihnen (meist zwischen 15 und 65 €).",
        "Der Preis ist mit Vertragsschluss ohne Abzug fällig. Sie bezahlen auf der Zahlungsseite, die sich nach dem Auftrag öffnet und deren Link Sie auch per E-Mail erhalten, mit den dort angebotenen Zahlungsarten oder per Überweisung. Nach Zahlungseingang erhalten Sie eine Rechnung.",
        "Geht Ihre Zahlung nicht ein, erinnern wir Sie 2 und 5 Tage nach dem Auftrag per E-Mail. Die gesetzlichen Regeln zum Zahlungsverzug bleiben unberührt.",
      ],
    },
    {
      title: "§ 7 Ausführung",
      paragraphs: [
        "Haben Sie bei der Bestellung verlangt, dass wir sofort beginnen, reichen wir Ihre Gewerbeanzeige unmittelbar nach dem Auftrag beim zuständigen Gewerbeamt ein, unabhängig davon, ob Ihre Zahlung schon eingegangen ist. Lässt sich das zuständige Amt nicht eindeutig bestimmen oder scheitert der Versand, reichen wir von Hand ein, in der Regel am selben oder nächsten Werktag.",
        "Fehlen Angaben oder sind sie widersprüchlich, melden wir uns per E-Mail oder Telefon. Bis Sie geantwortet haben, ruht die Bearbeitung.",
        "Auf die Bearbeitungszeit des Amts haben wir keinen Einfluss.",
      ],
    },
    {
      title: "§ 8 Widerrufsrecht",
      paragraphs: [
        `Verbrauchern steht ein gesetzliches Widerrufsrecht zu. Einzelheiten finden Sie in der Widerrufsbelehrung unter ${siteUrl()}/widerruf. Den Widerruf können Sie auch online unter ${siteUrl()}${WITHDRAWAL_PATH} erklären.`,
        "Das Widerrufsrecht erlischt, wenn wir Ihre Gewerbeanzeige beim zuständigen Gewerbeamt eingereicht haben und Sie vor der Bestellung ausdrücklich verlangt haben, dass wir vor Ablauf der Widerrufsfrist beginnen, und bestätigt haben, dass Sie Ihr Widerrufsrecht dann verlieren.",
        "Widerrufen Sie, bevor wir eingereicht haben, schulden Sie für die bereits erbrachte Prüfung einen angemessenen Wertersatz nach der Widerrufsbelehrung. Wir verzichten darauf und erstatten bereits Gezahltes vollständig.",
      ],
    },
    {
      title: "§ 9 Haftung",
      paragraphs: [
        "Wir haften unbeschränkt bei Vorsatz und grober Fahrlässigkeit, bei Verletzung des Lebens, des Körpers oder der Gesundheit sowie nach dem Produkthaftungsgesetz.",
        "Bei leichter Fahrlässigkeit haften wir nur bei Verletzung einer wesentlichen Vertragspflicht, deren Erfüllung die ordnungsgemäße Durchführung des Vertrags überhaupt erst ermöglicht und auf deren Einhaltung Sie regelmäßig vertrauen dürfen (Kardinalpflicht). In diesem Fall ist die Haftung auf den vorhersehbaren, vertragstypischen Schaden begrenzt.",
        "Für Entscheidungen, Fehler und Verzögerungen der Ämter sowie für Folgen unrichtiger Angaben des Kunden haften wir nicht. Die vorstehenden Beschränkungen gelten auch zugunsten unserer Mitarbeiter und Erfüllungsgehilfen.",
      ],
    },
    {
      title: "§ 10 Datenschutz",
      paragraphs: [`Wir verarbeiten Ihre Daten, um Ihre Gewerbeanzeige zu erstellen und beim Amt einzureichen. Einzelheiten finden Sie in der Datenschutzerklärung unter ${siteUrl()}/datenschutz.`],
    },
    {
      title: "§ 11 Streitbeilegung",
      paragraphs: ["Wir sind nicht bereit und nicht verpflichtet, an einem Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen."],
    },
    {
      title: "§ 12 Schlussbestimmungen",
      paragraphs: [
        "Es gilt das Recht der Bundesrepublik Deutschland unter Ausschluss des UN-Kaufrechts. Bei Verbrauchern gilt diese Rechtswahl nur, soweit dadurch nicht zwingende Verbraucherschutzvorschriften des Staates entzogen werden, in dem der Verbraucher seinen gewöhnlichen Aufenthalt hat.",
        `Ist der Kunde Kaufmann, juristische Person des öffentlichen Rechts oder öffentlich-rechtliches Sondervermögen, ist Gerichtsstand für alle Streitigkeiten aus diesem Vertrag der Sitz von ${firma}.`,
        "Sollte eine Bestimmung dieser AGB unwirksam sein, bleibt der Vertrag im Übrigen wirksam.",
      ],
    },
  ];
}

/** Datenschutzerklärung (Seite /datenschutz). Bei neuen Diensten oder geänderten Fristen mitpflegen. */
export function datenschutz(): Section[] {
  const firma = site.company || site.name;
  const rep = site.imprint.euRepresentative;
  return [
    {
      title: "1. Verantwortlicher",
      paragraphs: [
        `Verantwortlich für die Verarbeitung Ihrer Daten auf dieser Website ist: ${anbieter()}.`,
        ...(rep ? [`Unser Vertreter in der Europäischen Union nach Art. 27 DSGVO: ${rep}.`] : []),
        `Bei Fragen zum Datenschutz erreichen Sie uns unter ${supportEmail()}.`,
      ],
    },
    {
      title: "2. Überblick",
      paragraphs: [
        "Wir verarbeiten personenbezogene Daten nur, soweit es für den Betrieb dieser Website und die Ausführung Ihres Auftrags nötig ist: Wir erstellen aus Ihren Angaben Ihre Gewerbeanzeige und reichen sie beim zuständigen Gewerbeamt ein. Wir setzen keine Werbe- oder Analyse-Cookies ein, binden keine Dienste von Werbe- oder Analyseanbietern ein und geben Ihre Daten nicht zu Werbezwecken weiter.",
      ],
    },
    {
      title: "3. Hosting und Aufruf der Website",
      paragraphs: [
        "Diese Website wird bei Vercel Inc. (USA) gehostet und über Server in Frankfurt am Main ausgeliefert. Beim Aufruf jeder Seite verarbeitet der Hoster technisch notwendige Daten: IP-Adresse, Datum und Uhrzeit, aufgerufene Seite, Browser und Betriebssystem sowie die zuvor besuchte Seite. Diese Daten dienen der Auslieferung und Sicherheit der Website und werden nach kurzer Zeit gelöscht.",
        "Schriften und Programmteile der Website liefern wir von unserem eigenen Server aus. Beim Aufruf werden keine Daten an Google oder andere Drittanbieter übertragen.",
        "Rechtsgrundlage ist unser berechtigtes Interesse an einem sicheren und stabilen Betrieb (Art. 6 Abs. 1 lit. f DSGVO). Mit Vercel besteht ein Vertrag zur Auftragsverarbeitung. Soweit Daten in die USA gelangen können, stützt sich die Übermittlung auf das EU-US Data Privacy Framework bzw. auf EU-Standardvertragsklauseln.",
        "Die Datenbank mit den Auftragsdaten betreiben wir bei Neon Inc. (USA) auf Servern in Frankfurt am Main. Auch hier besteht ein Vertrag zur Auftragsverarbeitung, und es gelten die genannten Garantien für eine Übermittlung in die USA.",
      ],
    },
    {
      title: "4. Ihr Auftrag",
      paragraphs: [
        "Für Ihren Auftrag verarbeiten wir die Angaben, die der amtliche Vordruck der Gewerbeanzeige verlangt: Name, Geburtsname, Geburtsdatum und -ort, Staatsangehörigkeit, Wohnanschrift, Telefon und E-Mail-Adresse, bei Gesellschaften auch die Angaben zu Gesellschaftern und gesetzlichen Vertretern sowie zum Registereintrag, außerdem Anschrift und Tätigkeit des Betriebs, Beginn, Zahl der Beschäftigten und Angaben zu Erlaubnissen oder zur Handwerksrolle. Dazu kommen Ihre Unterschrift, auf Wunsch eine Kopie Ihres Ausweises sowie Zeitpunkt und Inhalt Ihrer Erklärungen bei der Bestellung (AGB, sofortiger Beginn).",
        "Rechtsgrundlage ist die Erfüllung des Vertrags und vorvertraglicher Maßnahmen (Art. 6 Abs. 1 lit. b DSGVO). Ohne diese Angaben können wir die Gewerbeanzeige nicht erstellen.",
        "Ausweiskopie: Das Gewerbeamt kann verlangen, dass Sie sich ausweisen. Das Hochladen Ihres Ausweises ist freiwillig. Sie können den Ausweis stattdessen selbst beim Amt vorlegen. Nicht benötigte Angaben (z. B. Zugangs- und Seriennummer) dürfen Sie schwärzen.",
        "Antragsdaten, Unterschrift und Ausweiskopie speichern wir verschlüsselt (AES-256). Zugriff haben nur Mitarbeiter, die Ihren Auftrag bearbeiten. Abrufe von Ausweis, Unterschrift und Antragsdaten werden protokolliert.",
        "Zum Schutz vor Missbrauch des Bestellformulars speichern wir einen nicht umkehrbaren Prüfwert (Hash) Ihrer IP-Adresse, nicht die IP-Adresse selbst (Art. 6 Abs. 1 lit. f DSGVO).",
      ],
    },
    {
      title: "5. Weitergabe an das Gewerbeamt",
      paragraphs: [
        "Zur Ausführung des Auftrags übermitteln wir Ihre Gewerbeanzeige mit Ihrer Unterschrift und, falls hochgeladen, der Ausweiskopie an das für Ihren Betrieb zuständige Gewerbeamt: per Fax, wenn das Amt eine Faxnummer hat, sonst per E-Mail und als letzter Weg per Post. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO.",
        "Für den Faxversand nutzen wir die sipgate GmbH, Düsseldorf, für den Briefversand den Druck- und Versanddienst LetterXpress (Deutschland), der den Brief druckt, kuvertiert und bei der Deutschen Post einliefert. Mit beiden besteht ein Vertrag zur Auftragsverarbeitung. Zu jedem Versand speichern wir ein Versandprotokoll (beim Fax den Sendebericht des Anbieters) als Nachweis. Es enthält Angaben aus Ihrer Gewerbeanzeige und wird zusammen mit den Antragsdaten gelöscht.",
        "Das Gewerbeamt verarbeitet die Daten in eigener Verantwortung. Es ist gesetzlich verpflichtet, Daten aus der Gewerbeanzeige an weitere Stellen weiterzugeben, unter anderem an das Finanzamt, die Industrie- und Handelskammer oder Handwerkskammer, die Berufsgenossenschaft, die Agentur für Arbeit und das Statistische Landesamt (§ 14 Abs. 8 bis 14 GewO). Darauf haben wir keinen Einfluss.",
        "Wir führen zu jedem Auftrag fest, welches Amt ihn wann auf welchem Weg erhalten hat.",
      ],
    },
    {
      title: "6. Zahlung und Rechnung",
      paragraphs: [
        "Kartenzahlung, SEPA-Lastschrift und PayPal wickeln wir über Stripe Payments Europe Ltd., Dublin, Irland, ab. Stripe erhält dazu Ihre Zahlungsdaten, Name, E-Mail-Adresse, Betrag und Auftragsnummer und verarbeitet sie auch zur Betrugsvorbeugung in eigener Verantwortung. Wählen Sie PayPal, werden Sie zu PayPal (Europe) S.à r.l. et Cie, S.C.A., Luxemburg, weitergeleitet. Kartendaten speichern wir selbst nicht.",
        "Bei Überweisung verarbeiten wir die Angaben aus Ihrer Zahlung (Name, IBAN, Betrag, Verwendungszweck). Nach Zahlungseingang erstellen wir eine Rechnung mit Ihrem Namen, gegebenenfalls Ihrer Firma, Ihrer Anschrift und den Auftragsdaten.",
        "Rechtsgrundlage ist Art. 6 Abs. 1 lit. b und c DSGVO, für die Betrugsvorbeugung Art. 6 Abs. 1 lit. f DSGVO.",
      ],
    },
    {
      title: "7. E-Mails an Sie",
      paragraphs: [
        "Wir senden Ihnen E-Mails, die zum Auftrag gehören: Bestellbestätigung mit Zahlungslink, Zahlungseingang, Nachricht über die Einreichung beim Gewerbeamt, bis zu zwei Zahlungserinnerungen und gegebenenfalls die Eingangsbestätigung eines Widerrufs. Werbung per E-Mail senden wir nicht. Die E-Mails versenden wir über den Postausgangsserver unseres E-Mail-Anbieters. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO.",
      ],
    },
    {
      title: "8. Speicher im Browser und Cookies",
      paragraphs: [
        "Während Sie den Antrag ausfüllen, speichern wir Ihre Eingaben im lokalen Speicher Ihres Browsers (localStorage), damit sie beim Neuladen oder bei einer Unterbrechung nicht verloren gehen. Diese Daten verlassen Ihren Browser erst, wenn Sie den Auftrag absenden, und werden danach im Browser gelöscht. Nach dem Absenden merkt sich der Browser bis zum Schließen des Tabs die Auftragsnummer (sessionStorage), um die Zahlungsseite zu öffnen. Rechtsgrundlage ist § 25 Abs. 2 Nr. 2 TDDDG in Verbindung mit Art. 6 Abs. 1 lit. b DSGVO.",
        "Auf den öffentlichen Seiten setzen wir keine Cookies. Nur der Verwaltungsbereich für unsere Mitarbeiter verwendet ein technisch notwendiges Anmelde-Cookie.",
      ],
    },
    {
      title: "9. Übermittlung in Drittländer",
      paragraphs: [
        `Unser Unternehmen (${firma}) hat seinen Sitz in Dubai, Vereinigte Arabische Emirate. Für dieses Land gibt es keinen Angemessenheitsbeschluss der EU-Kommission. Soweit wir Ihre Daten zur Bearbeitung Ihres Auftrags aus Dubai abrufen, ist die Übermittlung für die Erfüllung des Vertrags mit Ihnen erforderlich (Art. 49 Abs. 1 lit. b DSGVO). Die Daten selbst liegen auf Servern in Frankfurt am Main.`,
      ],
    },
    {
      title: "10. Speicherdauer",
      paragraphs: [
        `Ausweiskopie und Unterschrift löschen wir automatisch ${DELETE_DAYS.ausweis} Tage, nachdem der Auftrag abgeschlossen, abgelehnt oder storniert wurde. Die übrigen Antragsdaten löschen wir nach ${DELETE_DAYS.antrag} Tagen.`,
        "Für Buchhaltung und Nachweise behalten wir danach nur Name, E-Mail-Adresse, Ort und Tätigkeit des Betriebs, Auftragsnummer, Betrag und Bearbeitungsverlauf. Rechnungen und Zahlungsbelege bewahren wir auf, solange gesetzliche Aufbewahrungspflichten bestehen (in der Regel 8 bzw. 10 Jahre).",
      ],
    },
    {
      title: "11. Ihre Rechte",
      paragraphs: [
        "Sie haben das Recht auf Auskunft (Art. 15 DSGVO), Berichtigung (Art. 16), Löschung (Art. 17), Einschränkung der Verarbeitung (Art. 18), Datenübertragbarkeit (Art. 20) und Widerruf erteilter Einwilligungen mit Wirkung für die Zukunft (Art. 7 Abs. 3). Schreiben Sie uns dazu an die oben genannte E-Mail-Adresse.",
        "Widerspruchsrecht: Soweit wir Daten auf Grundlage berechtigter Interessen verarbeiten (Art. 6 Abs. 1 lit. f DSGVO), können Sie aus Gründen, die sich aus Ihrer besonderen Situation ergeben, jederzeit widersprechen (Art. 21 DSGVO).",
        "Sie können sich bei einer Datenschutz-Aufsichtsbehörde beschweren, insbesondere in dem EU-Mitgliedstaat Ihres Aufenthaltsorts oder Arbeitsplatzes (Art. 77 DSGVO).",
        "Eine automatisierte Entscheidungsfindung einschließlich Profiling findet nicht statt.",
      ],
    },
    {
      title: "12. Sicherheit",
      paragraphs: ["Die Website wird ausschließlich verschlüsselt (HTTPS) übertragen. Antragsdaten, Ausweiskopien und Unterschriften speichern wir zusätzlich verschlüsselt."],
    },
  ];
}
