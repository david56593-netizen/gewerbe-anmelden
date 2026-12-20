import type { Metadata } from "next";
import SetupForm from "@/components/admin/SetupForm";

export const metadata: Metadata = { title: "Zugang einrichten" };

export default function Page() {
  return (
    <div className="mx-auto max-w-lg px-4 py-16">
      <h1 className="mb-2 text-2xl font-bold text-brand-700">Zugang zur Verwaltung einrichten</h1>
      <p className="mb-6 text-sm text-slate-600">
        Hier legen Sie einen Zugang für sich oder einen Mitarbeiter an. Sie brauchen dafür den Einrichtungs-Code
        (in Vercel als <code>ADMIN_SETUP_TOKEN</code> hinterlegt) und eine Bestätigungs-App auf dem Handy, z. B.
        Google Authenticator, Microsoft Authenticator oder 1Password.
      </p>
      <SetupForm />
    </div>
  );
}
