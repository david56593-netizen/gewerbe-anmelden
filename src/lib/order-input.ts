import { z } from "zod";

/** Rechtsformen und Servicegebühr in Euro (inkl. USt.), wie im Antrag (index.html, Konstante RF). */
export const LEGAL_FORMS: Record<string, { label: string; price: number }> = {
  einzel: { label: "Einzelunternehmen / Kleingewerbe", price: 49 },
  gbr: { label: "GbR", price: 69 },
  ohg: { label: "OHG", price: 69 },
  kg: { label: "KG", price: 69 },
  gmbhcokg: { label: "GmbH & Co. KG", price: 79 },
  gmbh: { label: "GmbH", price: 79 },
  ug: { label: "UG (haftungsbeschränkt)", price: 79 },
  ag: { label: "AG", price: 79 },
  ev: { label: "e.V.", price: 79 },
  eg: { label: "eG", price: 79 },
  stiftung: { label: "Stiftung", price: 79 },
  sonst: { label: "Sonstige", price: 79 },
};

export const KIND_LABEL: Record<string, string> = {
  haupt: "Hauptniederlassung",
  zweig: "Zweigniederlassung",
  unselb: "Unselbständige Zweigstelle",
  reise: "Reisegewerbe",
};

export const REASON_LABEL: Record<string, string> = {
  neu: "Neugründung",
  ueber: "Übernahme",
  form: "Wechsel der Rechtsform",
  gesell: "Gesellschaftereintritt",
  umwand: "Umwandlung",
  umzug: "Zuzug aus anderer Gemeinde",
};

const str = (max = 300) => z.string().trim().max(max);
const req = (max = 300) => str(max).min(1);
const yes = z.literal(true);

/**
 * Prüfung der Antragsdaten auf dem Server. Spiegelt die Pflichtfelder aus index.html (validate()).
 * Unbekannte Felder werden verworfen, damit nur bekannte Angaben gespeichert werden.
 */
export const antragSchema = z
  .object({
    fuer: z.enum(["haupt", "zweig", "unselb", "reise"]),
    grund: z.enum(["neu", "ueber", "form", "gesell", "umwand", "umzug"]),
    rf: z.enum(Object.keys(LEGAL_FORMS) as [string, ...string[]]),
    oeff: z.enum(["ja", "nein", "unb"]),
    regname: str(500).optional(),
    regnr: str().optional(),
    anzgf: str(10).optional(),
    fname: str().optional(),

    nn: req(),
    vn: req(),
    gesch: z.enum(["m", "w", "d", "o"]),
    gebabw: z.boolean().optional(),
    gebname: str().optional(),
    gebT: req(2),
    gebM: req(2),
    gebJ: req(4),
    gebort: req(),
    nat: z.enum(["de", "andere"]),
    natand: str().optional(),

    w_str: req(), w_nr: req(20), w_plz: z.string().regex(/^\d{5}$/), w_ort: req(),
    w_pre: str(5).optional(), w_tel: str(40).optional(), w_mail: z.email().max(200),
    same: z.boolean().optional(),
    b_str: str().optional(), b_nr: str(20).optional(), b_plz: str(5).optional(), b_ort: str().optional(),
    b_pre: str(5).optional(), b_tel: str(40).optional(), b_mail: str(200).optional(),
    h_str: str().optional(), h_nr: str(20).optional(), h_plz: str(5).optional(), h_ort: str().optional(),
    h_pre: str(5).optional(), h_tel: str(40).optional(), h_mail: str(200).optional(),
    vertreter: str().optional(), v_tel: str(40).optional(), v_mail: str(200).optional(),
    fadr: str(500).optional(),

    taet: req(2000),
    neben: z.enum(["ja", "nein"]),
    begT: req(2),
    begM: req(2),
    begJ: req(4),
    art: z.enum(["ind", "hw", "handel", "sonst"]),
    vz: str(10).optional(),
    tz: str(10).optional(),
    frueher: str().optional(),
    uvt: str().optional(), uvtnb: z.boolean().optional(),
    unr: str().optional(), unrnb: z.boolean().optional(),

    idlater: z.boolean().optional(),
    ok1: yes,
    agb: yes,
    wid: yes,
  })
  .superRefine((d, ctx) => {
    const need = (k: keyof typeof d) => {
      if (!String(d[k] ?? "").trim()) ctx.addIssue({ code: "custom", path: [k], message: "fehlt" });
    };
    if (d.rf !== "einzel") { need("regname"); need("anzgf"); }
    if (d.gebabw) need("gebname");
    if (d.nat === "andere") need("natand");
    if (!d.same) { need("b_str"); need("b_nr"); need("b_ort"); if (!/^\d{5}$/.test(d.b_plz ?? "")) need("b_plz"); }
    if (d.fuer === "zweig" || d.fuer === "unselb") { need("h_str"); need("h_ort"); need("vertreter"); }
    if (d.grund === "umzug") need("fadr");
  });

export type Antrag = z.infer<typeof antragSchema>;

export const fmtDmy = (t?: string, m?: string, j?: string) =>
  t && m && j ? `${t.padStart(2, "0")}.${m.padStart(2, "0")}.${j}` : "";
