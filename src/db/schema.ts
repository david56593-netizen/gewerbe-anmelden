import {
  boolean,
  customType,
  date,
  jsonb,
  index,
  integer,
  pgEnum,
  primaryKey,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => "bytea" });

/* ------------------------------------------------------------------ */
/* Aufträge                                                            */
/* ------------------------------------------------------------------ */

/**
 * eingegangen → bezahlt → eingereicht (beim Gewerbeamt) → bestaetigt (Gewerbeschein liegt vor) → abgeschlossen
 * außerdem: rueckfrage (wir warten auf Kunde oder Amt), abgelehnt, storniert
 */
export const orderStatus = pgEnum("order_status", [
  "eingegangen",
  "bezahlt",
  "eingereicht",
  "rueckfrage",
  "bestaetigt",
  "abgeschlossen",
  "abgelehnt",
  "storniert",
]);

export const orders = pgTable(
  "orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Fortlaufende Nummer für die Auftragsnummer GA-<Jahr>-<00001>. */
    seq: serial("seq").notNull(),
    orderNumber: text("order_number").notNull(),
    status: orderStatus("status").notNull().default("eingegangen"),

    /**
     * Alle Angaben aus dem Antrag (JSON), verschlüsselt mit AES-256-GCM.
     * Wird nach Ablauf der Löschfrist auf NULL gesetzt.
     */
    dataEnc: bytea("data_enc"),

    // Nur die Felder, die für Liste und Suche nötig sind, liegen unverschlüsselt vor.
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull(),
    company: text("company"),
    email: text("email").notNull(),
    phone: text("phone"),
    legalForm: text("legal_form").notNull(),
    kind: text("kind").notNull(), // haupt | zweig | unselb | reise
    reason: text("reason").notNull(), // neu | ueber | form | gesell | umwand | umzug
    businessPostalCode: text("business_postal_code").notNull(),
    businessCity: text("business_city").notNull(),
    activity: text("activity").notNull(),
    startDate: text("start_date"), // TT.MM.JJJJ wie im Antrag
    idStatus: text("id_status").notNull(), // hochgeladen | beim_amt | geloescht

    priceCents: integer("price_cents").notNull(),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    /** Zustimmung zu AGB und sofortigem Beginn – Zeitpunkt als Nachweis. */
    consentAt: timestamp("consent_at", { withTimezone: true }).notNull(),
    /** Geheimer Link für den Kunden (Zahlung, Nachreichen). Nur als SHA-256 gespeichert. */
    accessTokenHash: text("access_token_hash").notNull(),
    /** Derselbe Link verschlüsselt, damit Erinnerungs-Mails den Zahlungslink enthalten können. */
    accessTokenEnc: bytea("access_token_enc"),
    /** SHA-256 der IP (gegen Massenanfragen), nicht die IP selbst. */
    ipHash: text("ip_hash"),

    /** Zuständiges Gewerbeamt und Einreichungsweg (email | fax | post), von Hand beim Einreichen erfasst. */
    authorityName: text("authority_name"),
    submissionChannel: text("submission_channel"),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),

    internalNote: text("internal_note"),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    dataDeletedAt: timestamp("data_deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("orders_number_idx").on(t.orderNumber),
    index("orders_status_idx").on(t.status),
    index("orders_created_idx").on(t.createdAt),
    index("orders_email_idx").on(t.email),
    index("orders_ip_idx").on(t.ipHash, t.createdAt),
  ],
);

/** Ausweis und Unterschrift – verschlüsselt (AES-256-GCM) direkt in der Datenbank. */
export const uploads = pgTable(
  "uploads",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(), // "ausweis" | "unterschrift"
    encryptedData: bytea("encrypted_data"), // nach Ablauf der Löschfrist NULL
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [index("uploads_order_idx").on(t.orderId)],
);

/** Verlauf je Auftrag: Statuswechsel, Notizen, wer wann Ausweis oder PDF angesehen hat. Nachweis, nicht löschen. */
export const orderEvents = pgTable(
  "order_events",
  {
    id: serial("id").primaryKey(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    note: text("note"),
    /** Wer es gemacht hat (E-Mail des Mitarbeiters); leer = Kunde oder System. */
    actor: text("actor"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("order_events_order_idx").on(t.orderId, t.createdAt)],
);

/**
 * Versand des Antrags ans Gewerbeamt (Fax, E-Mail, Post) mit Versandprotokoll. Je Auftrag höchstens ein Versuch,
 * der läuft oder geklappt hat (Index unten); gescheiterte Versuche bleiben als Nachweis stehen.
 */
export const versand = pgTable(
  "versand",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    /** fax | email | post */
    kanal: text("kanal").notNull(),
    /** laeuft | gesendet | fehlgeschlagen */
    status: text("status").notNull().default("laeuft"),
    gewerbeamtId: integer("gewerbeamt_id"),
    amtName: text("amt_name").notNull(),
    /** Faxnummer, E-Mail-Adresse oder Anschrift */
    empfaenger: text("empfaenger").notNull(),
    /** api = eigene Versand-API, test = simuliert */
    anbieter: text("anbieter").notNull(),
    test: boolean("test").notNull().default(false),
    /** Vorgangsnummer beim Anbieter (Fax-Session, Message-ID, Druckauftrag) */
    externeId: text("externe_id"),
    seiten: integer("seiten"),
    fehler: text("fehler"),
    /** Versandprotokoll als PDF, verschlüsselt (enthält personenbezogene Daten) */
    protokollEnc: bytea("protokoll_enc"),
    actor: text("actor"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    abgeschlossenAt: timestamp("abgeschlossen_at", { withTimezone: true }),
  },
  (t) => [
    index("versand_order_idx").on(t.orderId, t.createdAt),
    uniqueIndex("versand_aktiv_idx").on(t.orderId).where(sql`${t.status} in ('laeuft', 'gesendet')`),
  ],
);

/** Zahlungsversuche (Stripe Checkout oder Überweisung), wie beim Grundbuchportal. */
export const payments = pgTable(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    provider: text("provider").notNull().default("stripe"), // stripe | ueberweisung | hand
    method: text("method"), // karte | paypal | sepa | ueberweisung
    checkoutSessionId: text("checkout_session_id"),
    paymentIntentId: text("payment_intent_id"),
    amountCents: integer("amount_cents").notNull(),
    currency: text("currency").notNull().default("eur"),
    status: text("status").notNull().default("offen"), // offen | bezahlt | fehlgeschlagen
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    paidAt: timestamp("paid_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("payments_session_idx").on(t.checkoutSessionId), index("payments_order_idx").on(t.orderId)],
);

export type InvoiceItem = { text: string; grossCents: number; vatRate: number };

/** Rechnungen, fortlaufende Nummer RE-<Jahr>-<00001>, wird nie neu vergeben. Empfänger und Positionen sind eingefroren. */
export const invoices = pgTable(
  "invoices",
  {
    id: serial("id").primaryKey(),
    number: text("number").notNull(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "restrict" }),
    issuedAt: timestamp("issued_at", { withTimezone: true }).notNull().defaultNow(),
    serviceDate: timestamp("service_date", { withTimezone: true }).notNull(),
    customer: jsonb("customer").$type<{ name: string; company: string | null; street: string; postalCode: string; city: string; email: string }>().notNull(),
    items: jsonb("items").$type<InvoiceItem[]>().notNull(),
    netCents: integer("net_cents").notNull(),
    vatCents: integer("vat_cents").notNull(),
    totalCents: integer("total_cents").notNull(),
    paymentNote: text("payment_note"),
    emailedAt: timestamp("emailed_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("invoices_number_idx").on(t.number), uniqueIndex("invoices_order_idx").on(t.orderId)],
);

/* ------------------------------------------------------------------ */
/* Verwaltungszugänge (wie beim Grundbuchportal)                       */
/* ------------------------------------------------------------------ */

export const adminUsers = pgTable(
  "admin_users",
  {
    id: serial("id").primaryKey(),
    email: text("email").notNull(),
    name: text("name").notNull(),
    passwordHash: text("password_hash").notNull(),
    /** Geheimnis für die Bestätigungs-App (verschlüsselt, base64). */
    totpSecretEnc: text("totp_secret_enc").notNull(),
    /** Letzter verwendeter Zeitschritt, damit ein Code nicht zweimal gilt. */
    totpLastStep: integer("totp_last_step"),
    disabled: boolean("disabled").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("admin_users_email_idx").on(t.email)],
);

export const adminSessions = pgTable(
  "admin_sessions",
  {
    /** SHA-256 des Cookie-Werts; der Wert selbst wird nie gespeichert. */
    id: text("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => adminUsers.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ip: text("ip"),
    userAgent: text("user_agent"),
  },
  (t) => [index("admin_sessions_user_idx").on(t.userId)],
);

/** Anmeldeversuche, um das Durchprobieren von Passwörtern zu bremsen. */
export const adminLoginAttempts = pgTable(
  "admin_login_attempts",
  {
    id: serial("id").primaryKey(),
    email: text("email").notNull(),
    ip: text("ip"),
    success: boolean("success").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("admin_login_attempts_idx").on(t.createdAt)],
);

/* ------------------------------------------------------------------ */
/* Verzeichnis der Gewerbeämter                                        */
/* ------------------------------------------------------------------ */

/**
 * Alle Gemeinden laut Destatis-Gemeindeverzeichnis (GV100AD).
 * Zuständig für die Gewerbeanzeige ist die Gemeinde der Betriebsstätte (§ 14 GewO),
 * in vielen Ländern erledigt das ein Amt, eine Samt-, Verbandsgemeinde oder Verwaltungsgemeinschaft.
 */
export const gemeinden = pgTable(
  "gemeinden",
  {
    ags: text("ags").primaryKey(), // Amtlicher Gemeindeschlüssel, 8-stellig
    ars: text("ars").notNull(), // Amtlicher Regionalschlüssel, 12-stellig (enthält den Gemeindeverband)
    name: text("name").notNull(),
    land: text("land").notNull(),
    kreis: text("kreis"),
    verbandName: text("verband_name"),
    verbandTyp: text("verband_typ"),
    einwohner: integer("einwohner"),
    plzVerwaltung: text("plz_verwaltung"),
    stand: date("stand").notNull(),
  },
  (t) => [index("gemeinden_ars_idx").on(t.ars), index("gemeinden_name_idx").on(t.name)],
);

/** Zuständige Stellen (Gewerbeamt, Ordnungsamt, Amt, Verbandsgemeinde …) mit Kontaktwegen. */
export const gewerbeaemter = pgTable(
  "gewerbeaemter",
  {
    id: serial("id").primaryKey(),
    /** Herkunfts-ID: PVOG-Organisationseinheit (z. B. L100042.OE.2199) oder gv:<Gemeinde/Verband> für Ersatzeinträge. */
    quelleId: text("quelle_id").notNull(),
    name: text("name").notNull(),
    /** Gemeinde oder Gemeindeverband, zu dem die Stelle gehört (abgeleitet). */
    traeger: text("traeger"),
    strasse: text("strasse"),
    plz: text("plz"),
    ort: text("ort"),
    postPostfach: text("post_postfach"),
    postStrasse: text("post_strasse"),
    postPlz: text("post_plz"),
    postOrt: text("post_ort"),
    email: text("email"),
    fax: text("fax"),
    telefon: text("telefon"),
    website: text("website"),
    kontaktformular: text("kontaktformular"),
    /** Bevorzugter Einreichungsweg: email, dann fax, dann post; „unbekannt“, wenn keine Anschrift vorliegt. */
    kanal: text("kanal").notNull(),
    anzahlGemeinden: integer("anzahl_gemeinden").notNull().default(0),
    quelle: text("quelle").notNull(),
    quelleUrl: text("quelle_url"),
    /** Woher E-Mail und Fax stammen: pvog_oe, pvog_kontaktperson, pvog_oe_ab_ummeldung, osm, keine. */
    quelleKanal: text("quelle_kanal"),
    /** Datum des Abrufs bei der Quelle. */
    stand: date("stand").notNull(),
    /** Von Hand geprüft oder geändert: der Import überschreibt solche Einträge nicht. */
    geprueft: boolean("geprueft").notNull().default(false),
    notiz: text("notiz"),
    geaendertVon: text("geaendert_von"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("gewerbeaemter_quelle_idx").on(t.quelleId), index("gewerbeaemter_plz_idx").on(t.plz)],
);

/** Welche Stelle für welche Gemeinde zuständig ist. Rang 1 = Vorschlag; Berlin und Hamburg je Bezirk. */
export const gewerbeamtZustaendigkeiten = pgTable(
  "gewerbeamt_zustaendigkeiten",
  {
    ags: text("ags")
      .notNull()
      .references(() => gemeinden.ags, { onDelete: "cascade" }),
    gewerbeamtId: integer("gewerbeamt_id")
      .notNull()
      .references(() => gewerbeaemter.id, { onDelete: "cascade" }),
    rang: integer("rang").notNull().default(1),
    bezirk: text("bezirk"),
    /** pvog, abgeleitet_verband, ersatz_osm, ersatz_gemeindeverzeichnis, manuell */
    herkunft: text("herkunft").notNull(),
    stand: date("stand").notNull(),
  },
  (t) => [primaryKey({ columns: [t.ags, t.gewerbeamtId] }), index("gewerbeamt_zust_amt_idx").on(t.gewerbeamtId)],
);

/** Postleitzahl und Ort → Gemeinde (aus OpenStreetMap über OpenPLZ API, ODbL). „strassen“ = Anzahl Straßen als Gewicht. */
export const plzOrte = pgTable(
  "plz_orte",
  {
    plz: text("plz").notNull(),
    ort: text("ort").notNull(),
    ags: text("ags").notNull(),
    bezirk: text("bezirk").notNull().default(""),
    strassen: integer("strassen").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.plz, t.ort, t.ags, t.bezirk] }), index("plz_orte_ags_idx").on(t.ags)],
);

/** Welcher Datenstand des Verzeichnisses eingespielt ist. */
export const verzeichnisImporte = pgTable("verzeichnis_importe", {
  id: serial("id").primaryKey(),
  stand: text("stand").notNull(),
  zeilen: integer("zeilen").notNull(),
  importedAt: timestamp("imported_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Gewerbeamt = typeof gewerbeaemter.$inferSelect;

export type Order = typeof orders.$inferSelect;
export type Versand = typeof versand.$inferSelect;
export type OrderStatus = (typeof orderStatus.enumValues)[number];
