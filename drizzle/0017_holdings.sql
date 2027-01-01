CREATE TABLE "holdings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"statement_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"name" text NOT NULL,
	"isin" text,
	"class" text NOT NULL,
	"units" numeric,
	"price" numeric,
	"currency" text NOT NULL,
	"is_price_in_percent" boolean NOT NULL,
	"value" numeric(18, 2) NOT NULL,
	"accrued_interest" numeric(18, 2),
	"purchase_price" numeric,
	"own_account" text,
	CONSTRAINT "holdings_statement_id_position_unique" UNIQUE("statement_id","position")
);
--> statement-breakpoint
ALTER TABLE "statements" ALTER COLUMN "opening" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "statements" ADD COLUMN "kind" text DEFAULT 'movements' NOT NULL;--> statement-breakpoint
ALTER TABLE "holdings" ADD CONSTRAINT "holdings_statement_id_statements_id_fk" FOREIGN KEY ("statement_id") REFERENCES "public"."statements"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "statements" ADD CONSTRAINT "statements_movements_have_opening" CHECK (("statements"."kind" = 'movements') = ("statements"."opening" IS NOT NULL));--> statement-breakpoint
ALTER TABLE "statements" ADD CONSTRAINT "statements_others_are_one_day" CHECK ("statements"."kind" = 'movements' OR "statements"."first_day" = "statements"."last_day");--> statement-breakpoint
-- Written by hand from here, as for payments in 0006: the family sees it, the owner adds it, and it goes with its statement.
ALTER TABLE holdings ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
GRANT SELECT, INSERT ON holdings TO pica_app;
--> statement-breakpoint
CREATE POLICY visible ON holdings FOR SELECT TO pica_app USING ((SELECT is_signed_in()));
--> statement-breakpoint
CREATE POLICY added ON holdings FOR INSERT TO pica_app WITH CHECK ((SELECT is_owner()));
