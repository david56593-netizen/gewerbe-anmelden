CREATE TABLE "versand" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"kanal" text NOT NULL,
	"status" text DEFAULT 'laeuft' NOT NULL,
	"gewerbeamt_id" integer,
	"amt_name" text NOT NULL,
	"empfaenger" text NOT NULL,
	"anbieter" text NOT NULL,
	"test" boolean DEFAULT false NOT NULL,
	"externe_id" text,
	"seiten" integer,
	"fehler" text,
	"protokoll_enc" "bytea",
	"actor" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"abgeschlossen_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "versand" ADD CONSTRAINT "versand_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "versand_order_idx" ON "versand" USING btree ("order_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "versand_aktiv_idx" ON "versand" USING btree ("order_id") WHERE "versand"."status" in ('laeuft', 'gesendet');