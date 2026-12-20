/** Zahlungsarten auf der Zahlungsseite (wie beim Grundbuchportal). PayPal und SEPA müssen im Stripe-Dashboard aktiviert sein. */
export const PAYMENT_METHODS = [
  { id: "karte", title: "Kreditkarte", subtitle: "Visa, Mastercard, Apple Pay", note: "Sofortige Zahlung. Sie geben Ihre Kartendaten auf der sicheren Seite unseres Zahlungsanbieters Stripe ein." },
  { id: "paypal", title: "PayPal", subtitle: "Mit PayPal-Konto", note: "Sie werden zu PayPal weitergeleitet und bestätigen die Zahlung dort." },
  { id: "sepa", title: "Lastschrift", subtitle: "SEPA-Einzug", note: "Der Betrag wird von Ihrem Konto abgebucht. Sie geben Ihre IBAN auf der sicheren Seite von Stripe ein." },
  { id: "ueberweisung", title: "Überweisung", subtitle: "Vorkasse", note: "Sie erhalten unsere Bankverbindung. Bitte überweisen Sie den Betrag zeitnah unter Angabe Ihrer Auftragsnummer." },
] as const;

export type PaymentMethodId = (typeof PAYMENT_METHODS)[number]["id"];

/** Bankverbindung für Überweisungen. Ohne IBAN wird „Überweisung“ nicht angeboten. */
export const bank = () => ({
  holder: process.env.BANK_INHABER ?? "",
  iban: process.env.BANK_IBAN ?? "",
  bic: process.env.BANK_BIC ?? "",
});

export const methodsOffered = () => PAYMENT_METHODS.filter((m) => m.id !== "ueberweisung" || !!bank().iban);
