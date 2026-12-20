import {
  boolean,
  customType,
  index,
  integer,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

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

export type Order = typeof orders.$inferSelect;
export type OrderStatus = (typeof orderStatus.enumValues)[number];
