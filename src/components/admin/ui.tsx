import Link from "next/link";

/** Kleine Bausteine für den Verwaltungsbereich (Server-Komponenten). */

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold text-brand-700">{title}</h1>
        {subtitle && <p className="text-sm text-slate-500">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

const CHIP_TONE = {
  amber: "bg-amber-100 text-amber-900",
  red: "bg-red-100 text-red-800",
  slate: "bg-slate-200 text-slate-700",
};

export function Chip({ href, active, label, n, tone }: { href: string; active: boolean; label: string; n?: number; tone?: keyof typeof CHIP_TONE }) {
  return (
    <Link
      href={href}
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition ${
        active ? "border-brand-500 bg-brand-500 text-white" : "border-line bg-white text-slate-700 hover:border-brand-500"
      }`}
    >
      {label}
      {n != null && n > 0 && (
        <span className={`rounded-full px-1.5 text-xs font-bold ${active ? "bg-white/20 text-white" : CHIP_TONE[tone ?? "slate"]}`}>{n}</span>
      )}
    </Link>
  );
}

/** Weiße Karte mit Kopfzeile. */
export function Panel({ title, action, children, className = "" }: { title?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-sm border border-line bg-white shadow-sm ${className}`}>
      {title && (
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
          <h2 className="font-semibold text-slate-800">{title}</h2>
          {action}
        </div>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

export const fmtDateTime = (d: Date) =>
  d.toLocaleString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" });

export { SearchBar } from "./SearchBar";

/** Seitenwechsel unter einer Liste. */
export function Pager({ page, total, size, href }: { page: number; total: number; size: number; href: (page: number) => string }) {
  const pages = Math.max(1, Math.ceil(total / size));
  if (pages <= 1) return null;
  return (
    <div className="flex items-center justify-between text-sm text-slate-600">
      <span>
        Seite {page} von {pages} · {(page - 1) * size + 1}–{Math.min(page * size, total)} von {total.toLocaleString("de-DE")}
      </span>
      <span className="flex gap-4">
        {page > 1 && <Link href={href(page - 1)} className="underline">← Zurück</Link>}
        {page < pages && <Link href={href(page + 1)} className="underline">Weiter →</Link>}
      </span>
    </div>
  );
}

/** Seitenzahl aus ?seite=, mindestens 1. */
export const pageParam = (v: string | string[] | undefined) => Math.max(1, Number.parseInt((Array.isArray(v) ? v[0] : v) ?? "1", 10) || 1);

/** Suchbegriff für ILIKE: Sonderzeichen entschärfen. */
export const likeTerm = (w: string) => `%${w.replace(/[%_\\]/g, (m) => "\\" + m)}%`;
