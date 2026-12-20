"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";

type Item = { href: string; label: string; icon: keyof typeof ICONS; badge?: number; tone?: "red" | "amber" };
export type Counts = { neu: number; rueckfrage: number; beimAmt: number; zahlungOffen: number };

const ICONS = {
  dashboard: "M4 13h6V4H4v9Zm0 7h6v-5H4v5Zm10 0h6v-9h-6v9Zm0-16v5h6V4h-6Z",
  chart: "M4 20V10m6 10V4m6 16v-7m4 7H2",
  list: "M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01",
  clock: "M12 7v5l3 2m6-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  alert: "M12 9v4m0 4h.01M10.3 3.9 2.5 17.5A2 2 0 0 0 4.2 20.5h15.6a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z",
  pin: "M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Zm0-9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z",
  id: "M3 6.5A1.5 1.5 0 0 1 4.5 5h15A1.5 1.5 0 0 1 21 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5v-11ZM9 13a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm-3 3.5c.5-1.4 1.6-2 3-2s2.5.6 3 2M14 10h4M14 13h3",
  users: "M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1m20 0v-1a4 4 0 0 0-3-3.9M15 3.1a4 4 0 0 1 0 7.8M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  euro: "M17 6.5A6.5 6.5 0 1 0 17 17.5M4 10h9M4 14h9",
  send: "m22 2-7 20-4-9-9-4 20-7Z M22 2 11 13",
  building: "M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6M9 10h.01M15 10h.01",
  settings: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-3a7.4 7.4 0 0 0-.1-1.3l2-1.6-2-3.4-2.4 1a7.5 7.5 0 0 0-2.2-1.3L14.3 3h-4l-.4 2.4a7.5 7.5 0 0 0-2.2 1.3l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.6l-2 1.6 2 3.4 2.4-1a7.5 7.5 0 0 0 2.2 1.3l.4 2.4h4l.4-2.4a7.5 7.5 0 0 0 2.2-1.3l2.4 1 2-3.4-2-1.6c.1-.4.1-.9.1-1.3Z",
  globe: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm-9-9h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18",
};

function Icon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={ICONS[name]} />
    </svg>
  );
}

function sections(c: Counts | null): { title: string; items: Item[] }[] {
  return [
    {
      title: "Übersicht",
      items: [
        { href: "/admin", label: "Dashboard", icon: "dashboard" },
        { href: "/admin/auftraege", label: "Alle Aufträge", icon: "list" },
        { href: "/admin/umsaetze", label: "Umsätze", icon: "chart" },
      ],
    },
    {
      title: "Zu erledigen",
      items: [
        { href: "/admin/auftraege?status=offen", label: "Neu und offen", icon: "alert", badge: c ? c.neu + c.rueckfrage : 0, tone: "amber" },
        { href: "/admin/auftraege?status=eingereicht", label: "Beim Gewerbeamt", icon: "clock", badge: c?.beimAmt },
        { href: "/admin/auftraege?merkmal=zahlung_offen", label: "Zahlung offen", icon: "euro", badge: c?.zahlungOffen },
      ],
    },
    {
      title: "Verwaltung",
      items: [
        { href: "/admin/kunden", label: "Kunden", icon: "users" },
        { href: "/admin/zahlungen", label: "Zahlungen", icon: "euro" },
        { href: "/admin/rechnungen", label: "Rechnungen", icon: "list" },
        { href: "/admin/gewerbeaemter", label: "Gewerbeämter", icon: "building" },
      ],
    },
    {
      title: "System",
      items: [
        { href: "/admin/einstellungen", label: "Einstellungen", icon: "settings" },
        { href: "/admin/mail-vorlagen", label: "E-Mail-Vorlagen", icon: "send" },
        { href: "/", label: "Zur Webseite", icon: "globe" },
      ],
    },
  ];
}

function isActive(href: string, path: string, query: string) {
  const [p, q = ""] = href.split("?");
  if (p === "/admin") return path === "/admin";
  if (p === "/admin/auftraege") return (path === p && q === query) || (!q && path.startsWith("/admin/auftrag/"));
  return path === p || path.startsWith(p + "/");
}

function Nav({ counts, onNavigate }: { counts: Counts | null; onNavigate?: () => void }) {
  const path = usePathname();
  const sp = useSearchParams();
  const query = ["status", "merkmal"].flatMap((k) => (sp.get(k) ? [`${k}=${sp.get(k)}`] : [])).join("&");
  return (
    <nav className="space-y-6">
      {sections(counts).map((s) => (
        <div key={s.title}>
          <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{s.title}</p>
          <ul className="space-y-0.5">
            {s.items.map((it) => {
              const active = isActive(it.href, path, query);
              return (
                <li key={it.href}>
                  <Link
                    href={it.href}
                    onClick={onNavigate}
                    className={`flex items-center gap-3 rounded-sm px-3 py-2 text-sm transition ${
                      active ? "bg-brand-50 font-semibold text-brand-600 ring-1 ring-brand-100" : "text-slate-700 hover:bg-slate-50 hover:text-brand-600"
                    }`}
                  >
                    <Icon name={it.icon} />
                    <span className="flex-1">{it.label}</span>
                    {!!it.badge && (
                      <span
                        className={`rounded-full px-2 text-xs font-bold ${
                          it.tone === "red" ? "bg-red-600 text-white" : it.tone === "amber" ? "bg-cta text-white" : "bg-slate-200 text-slate-700"
                        }`}
                      >
                        {it.badge}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function Sidebar({ counts, brand, footer }: { counts: Counts | null; brand: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-line bg-white lg:flex">
      <div className="border-b border-line px-5 py-5">{brand}</div>
      <div className="flex-1 overflow-y-auto px-3 py-5">
        <Nav counts={counts} />
      </div>
      {footer && <div className="border-t border-line px-5 py-4 text-sm">{footer}</div>}
    </aside>
  );
}

/** Auf dem Handy: Leiste oben mit Menü-Knopf. */
export function MobileBar({ counts, brand }: { counts: Counts | null; brand: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border-b border-line bg-white lg:hidden">
      <div className="flex items-center justify-between px-4 py-3">
        {brand}
        <button type="button" onClick={() => setOpen((o) => !o)} className="rounded-sm border border-brand-500 px-3 py-1.5 text-sm font-semibold text-brand-500" aria-expanded={open}>
          {open ? "Schließen" : "Menü"}
        </button>
      </div>
      {open && (
        <div className="border-t border-line px-3 py-4">
          <Nav counts={counts} onNavigate={() => setOpen(false)} />
        </div>
      )}
    </div>
  );
}
