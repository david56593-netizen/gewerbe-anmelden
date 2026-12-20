"use client";

import Form from "next/form";
import Link from "next/link";
import { useFormStatus } from "react-dom";

/** Große Suchleiste über einer Liste. Wechselt ohne Neuladen der ganzen Seite; weitere Filter gehen als versteckte Felder mit. */
export function SearchBar({ action, q, placeholder, keep = {} }: { action: string; q: string; placeholder: string; keep?: Record<string, string> }) {
  const rest = Object.entries(keep).filter(([, v]) => v);
  return (
    <Form action={action} role="search" className="flex gap-2 rounded-sm border border-line bg-white p-3 shadow-sm">
      {rest.map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <input name="q" type="search" defaultValue={q} placeholder={placeholder} aria-label="Suche" className="input flex-1" />
      <Submit />
      {q && (
        <Link href={action + (rest.length ? "?" + new URLSearchParams(rest).toString() : "")} className="self-center px-2 text-sm text-slate-500 underline">
          Zurücksetzen
        </Link>
      )}
    </Form>
  );
}

function Submit() {
  const { pending } = useFormStatus();
  return <button className="btn-primary !px-5" disabled={pending}>{pending ? "Sucht …" : "Suchen"}</button>;
}
