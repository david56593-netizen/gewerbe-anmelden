"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/db";
import type { ActionState } from "./order-actions";
import { requireAdmin } from "./session";

const text = (v: FormDataEntryValue | null, max = 300) => {
  const s = String(v ?? "").trim().slice(0, max);
  return s || null;
};

/** Kontaktdaten eines Gewerbeamts von Hand korrigieren. Danach überschreibt der Import den Eintrag nicht mehr. */
export async function updateGewerbeamt(_prev: ActionState, form: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const id = Number(form.get("id"));
  if (!Number.isInteger(id) || id <= 0) return { error: "Ungültige Eingabe." };
  const email = text(form.get("email"), 200)?.toLowerCase() ?? null;
  if (email && !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email)) return { error: "Die E-Mail-Adresse sieht nicht gültig aus." };
  const fax = text(form.get("fax"), 40);
  if (fax && !/^[+\d][\d\s/()-]{5,}$/.test(fax)) return { error: "Die Faxnummer sieht nicht gültig aus." };
  const patch = {
    name: text(form.get("name")) ?? undefined,
    strasse: text(form.get("strasse")),
    plz: text(form.get("plz"), 10),
    ort: text(form.get("ort")),
    postPostfach: text(form.get("postPostfach"), 40),
    postPlz: text(form.get("postPlz"), 10),
    postOrt: text(form.get("postOrt")),
    email,
    fax,
    telefon: text(form.get("telefon"), 40),
    website: text(form.get("website"), 500),
    notiz: text(form.get("notiz"), 2000),
  };
  const kanal = patch.email ? "email" : patch.fax ? "fax" : patch.strasse || patch.postPostfach ? "post" : "unbekannt";
  await db
    .update(schema.gewerbeaemter)
    .set({ ...patch, kanal, geprueft: true, geaendertVon: admin.email, updatedAt: new Date() })
    .where(eq(schema.gewerbeaemter.id, id));
  revalidatePath(`/admin/gewerbeaemter/${id}`);
  revalidatePath("/admin/gewerbeaemter");
  return { ok: "Gespeichert und als geprüft markiert." };
}
