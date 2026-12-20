/**
 * Name, Firmen- und Kontaktdaten. Die Firmenangaben sind aus dem Grundbuchportal übernommen (gleicher Betreiber,
 * von David bestätigt). Leere Angaben erscheinen in Rechtstexten als [Platzhalter].
 */
export const site = {
  name: "gewerbe-anmelden.online",
  tagline: "Privater Antragsservice zur Gewerbeanmeldung. Keine Behörde.",
  /** Rechtlicher Name des Unternehmens (Impressum, AGB, Rechnung). */
  company: "Digital Service Platforms L.L.C-FZ",
  postalAddress: { street: "Meydan Grandstand, 6th floor, Meydan Road", postalCode: "", city: "Dubai", country: "Vereinigte Arabische Emirate" },
  phone: "",
  invoice: {
    /** Steuernummer oder USt-IdNr. */
    taxNumber: "",
    vatId: "",
    managingDirector: "",
    register: "",
    /** Umsatzsteuer auf unsere Leistung in Prozent. 0 = auf Rechnungen, Website und in Mails wird keine MwSt. ausgewiesen (wie beim Grundbuchportal). */
    vatRatePercent: 0,
  },
  imprint: {
    representative: "",
    license: "",
    licenseAuthority: "",
    contentResponsible: "",
    euRepresentative: "",
  },
};

/** Wird Umsatzsteuer berechnet und auf der Rechnung ausgewiesen? */
export const vatActive = site.invoice.vatRatePercent > 0;

/** Öffentliche Adresse für Links in E-Mails und Stripe-Rücksprung. */
export const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL || "https://gewerbe-anmelden.online").replace(/\/$/, "");

/** Kontaktadresse (Impressum, E-Mails). */
export const supportEmail = () => process.env.SUPPORT_EMAIL || process.env.MAIL_REPLY_TO || "kontakt@gewerbe-anmelden.online";
