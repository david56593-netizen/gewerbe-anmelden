CREATE TABLE "gemeinden" (
	"ags" text PRIMARY KEY NOT NULL,
	"ars" text NOT NULL,
	"name" text NOT NULL,
	"land" text NOT NULL,
	"kreis" text,
	"verband_name" text,
	"verband_typ" text,
	"einwohner" integer,
	"plz_verwaltung" text,
	"stand" date NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gewerbeaemter" (
	"id" serial PRIMARY KEY NOT NULL,
	"quelle_id" text NOT NULL,
	"name" text NOT NULL,
	"traeger" text,
	"strasse" text,
	"plz" text,
	"ort" text,
	"post_postfach" text,
	"post_strasse" text,
	"post_plz" text,
	"post_ort" text,
	"email" text,
	"fax" text,
	"telefon" text,
	"website" text,
	"kontaktformular" text,
	"kanal" text NOT NULL,
	"anzahl_gemeinden" integer DEFAULT 0 NOT NULL,
	"quelle" text NOT NULL,
	"quelle_url" text,
	"quelle_kanal" text,
	"stand" date NOT NULL,
	"geprueft" boolean DEFAULT false NOT NULL,
	"notiz" text,
	"geaendert_von" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gewerbeamt_zustaendigkeiten" (
	"ags" text NOT NULL,
	"gewerbeamt_id" integer NOT NULL,
	"rang" integer DEFAULT 1 NOT NULL,
	"bezirk" text,
	"herkunft" text NOT NULL,
	"stand" date NOT NULL,
	CONSTRAINT "gewerbeamt_zustaendigkeiten_ags_gewerbeamt_id_pk" PRIMARY KEY("ags","gewerbeamt_id")
);
--> statement-breakpoint
CREATE TABLE "plz_orte" (
	"plz" text NOT NULL,
	"ort" text NOT NULL,
	"ags" text NOT NULL,
	"bezirk" text DEFAULT '' NOT NULL,
	"strassen" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "plz_orte_plz_ort_ags_bezirk_pk" PRIMARY KEY("plz","ort","ags","bezirk")
);
--> statement-breakpoint
CREATE TABLE "verzeichnis_importe" (
	"id" serial PRIMARY KEY NOT NULL,
	"stand" text NOT NULL,
	"zeilen" integer NOT NULL,
	"imported_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "gewerbeamt_zustaendigkeiten" ADD CONSTRAINT "gewerbeamt_zustaendigkeiten_ags_gemeinden_ags_fk" FOREIGN KEY ("ags") REFERENCES "public"."gemeinden"("ags") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gewerbeamt_zustaendigkeiten" ADD CONSTRAINT "gewerbeamt_zustaendigkeiten_gewerbeamt_id_gewerbeaemter_id_fk" FOREIGN KEY ("gewerbeamt_id") REFERENCES "public"."gewerbeaemter"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "gemeinden_ars_idx" ON "gemeinden" USING btree ("ars");--> statement-breakpoint
CREATE INDEX "gemeinden_name_idx" ON "gemeinden" USING btree ("name");--> statement-breakpoint
CREATE UNIQUE INDEX "gewerbeaemter_quelle_idx" ON "gewerbeaemter" USING btree ("quelle_id");--> statement-breakpoint
CREATE INDEX "gewerbeaemter_plz_idx" ON "gewerbeaemter" USING btree ("plz");--> statement-breakpoint
CREATE INDEX "gewerbeamt_zust_amt_idx" ON "gewerbeamt_zustaendigkeiten" USING btree ("gewerbeamt_id");--> statement-breakpoint
CREATE INDEX "plz_orte_ags_idx" ON "plz_orte" USING btree ("ags");