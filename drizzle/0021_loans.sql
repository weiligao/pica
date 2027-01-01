CREATE TABLE "borrowers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"statement_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"name" text NOT NULL,
	"numerator" integer,
	"denominator" integer,
	CONSTRAINT "borrowers_statement_id_position_unique" UNIQUE("statement_id","position"),
	CONSTRAINT "borrowers_share" CHECK (("borrowers"."numerator" IS NULL) = ("borrowers"."denominator" IS NULL)),
	CONSTRAINT "borrowers_share_of_one" CHECK ("borrowers"."numerator" > 0 AND "borrowers"."numerator" <= "borrowers"."denominator")
);
--> statement-breakpoint
ALTER TABLE "terms" ADD COLUMN "interest_from" date;--> statement-breakpoint
ALTER TABLE "terms" ADD COLUMN "interest_to" date;--> statement-breakpoint
ALTER TABLE "terms" ADD COLUMN "rate" numeric;--> statement-breakpoint
ALTER TABLE "terms" ADD COLUMN "fixed_until" date;--> statement-breakpoint
ALTER TABLE "terms" ADD COLUMN "repayment" numeric(18, 2);--> statement-breakpoint
ALTER TABLE "terms" ADD COLUMN "fees" numeric(18, 2);--> statement-breakpoint
ALTER TABLE "terms" ADD COLUMN "amount_due" numeric(18, 2);--> statement-breakpoint
ALTER TABLE "terms" ADD COLUMN "due_day" date;--> statement-breakpoint
ALTER TABLE "borrowers" ADD CONSTRAINT "borrowers_statement_id_statements_id_fk" FOREIGN KEY ("statement_id") REFERENCES "public"."statements"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- Written by hand from here, as for terms in 0020: the family sees it, the owner adds it, and it goes with its statement.
ALTER TABLE borrowers ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
GRANT SELECT, INSERT ON borrowers TO pica_app;
--> statement-breakpoint
CREATE POLICY visible ON borrowers FOR SELECT TO pica_app USING ((SELECT is_signed_in()));
--> statement-breakpoint
CREATE POLICY added ON borrowers FOR INSERT TO pica_app WITH CHECK ((SELECT is_owner()));
