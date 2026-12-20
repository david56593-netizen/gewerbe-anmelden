import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { MobileBar, Sidebar } from "@/components/admin/Sidebar";
import { logout } from "@/lib/admin/auth-actions";
import { dashboardCounts } from "@/lib/admin/data";
import { requireAdmin } from "@/lib/admin/session";
import { site } from "@/lib/site";

const brand = (
  <Link href="/admin" className="block" aria-label={`${site.name} – Verwaltung`}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src="/logo.svg" alt={site.name} className="h-10 w-auto" />
    <span className="mt-1.5 inline-block rounded-sm bg-brand-500 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">Verwaltung</span>
  </Link>
);

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen bg-slate-50">
      <div className="hidden w-64 shrink-0 border-r border-line bg-white lg:block">
        <Suspense fallback={null}>
          <SideNav />
        </Suspense>
      </div>
      <div className="min-w-0 flex-1">
        <Suspense fallback={<div className="h-14 border-b border-line bg-white lg:hidden" />}>
          <MobileNav />
        </Suspense>
        <main className="mx-auto max-w-[1400px] px-4 py-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}

async function loadCounts() {
  await connection();
  await requireAdmin();
  return dashboardCounts().catch(() => null);
}

async function SideNav() {
  const counts = await loadCounts();
  const footer = (
    <form action={logout}>
      <button className="w-full rounded-sm border border-line px-3 py-2 text-left text-slate-700 hover:bg-slate-50">Abmelden</button>
    </form>
  );
  return <Sidebar counts={counts} brand={brand} footer={footer} />;
}

async function MobileNav() {
  const counts = await loadCounts();
  return <MobileBar counts={counts} brand={brand} />;
}
