import type { Metadata } from "next";
import { Suspense } from "react";
import LegalPage from "@/components/legal/LegalPage";
import WithdrawalForm from "@/components/legal/WithdrawalForm";

export const metadata: Metadata = { title: "Vertrag widerrufen" };

/** Online-Widerrufsfunktion nach § 356a BGB: ohne Anmeldung, nur Name, Auftragsnummer und E-Mail. */
export default function Page(props: PageProps<"/widerruf/erklaeren">) {
  return (
    <LegalPage
      title="Vertrag widerrufen"
      intro={<p>Hier können Sie Ihren Auftrag widerrufen. Einen Grund müssen Sie nicht angeben. Sie erhalten sofort eine Bestätigung über den Eingang per E-Mail.</p>}
    >
      <Suspense fallback={<WithdrawalForm initialOrderNumber="" />}>
        <FormWithNumber {...props} />
      </Suspense>
      <p className="text-sm text-slate-500">
        Sie können den Widerruf auch per E-Mail oder Brief erklären. Die Adresse finden Sie in der{" "}
        <a href="/widerruf" className="underline">Widerrufsbelehrung</a>. Dort gibt es auch ein{" "}
        <a href="/widerruf/formular" className="underline">Muster-Widerrufsformular</a> zum Ausdrucken.
      </p>
    </LegalPage>
  );
}

async function FormWithNumber({ searchParams }: PageProps<"/widerruf/erklaeren">) {
  const nr = (await searchParams).nr;
  return <WithdrawalForm initialOrderNumber={typeof nr === "string" ? nr : ""} />;
}
