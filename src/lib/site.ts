export const site = {
  name: "gewerbe-anmelden.online",
  tagline: "Privater Antragsservice zur Gewerbeanmeldung. Keine Behörde.",
};

/** Öffentliche Adresse für Links in E-Mails und Stripe-Rücksprung. */
export const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL || "https://gewerbe-anmelden.online").replace(/\/$/, "");

/** Kontaktadresse in E-Mails (Antworten gehen an MAIL_REPLY_TO bzw. den Absender). */
export const supportEmail = () => process.env.MAIL_REPLY_TO || process.env.SUPPORT_EMAIL || "kontakt@gewerbe-anmelden.online";
