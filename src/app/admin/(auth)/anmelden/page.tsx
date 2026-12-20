import type { Metadata } from "next";
import LoginForm from "@/components/admin/LoginForm";
import { site } from "@/lib/site";

export const metadata: Metadata = { title: "Anmelden" };

export default function Page() {
  return (
    <div className="mx-auto max-w-sm px-4 py-16">
      <p className="text-sm text-slate-500">{site.name}</p>
      <h1 className="mb-6 text-2xl font-bold text-brand-700">Verwaltung – Anmelden</h1>
      <LoginForm />
      <p className="mt-6 text-xs text-slate-500">
        Zugang nur für Mitarbeiter. Nach 5 falschen Versuchen ist die Anmeldung 15 Minuten gesperrt.
      </p>
    </div>
  );
}
