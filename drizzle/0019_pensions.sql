CREATE TABLE "expected_pensions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"statement_id" uuid NOT NULL,
	"age_months" integer NOT NULL,
	"is_regular_age" boolean NOT NULL,
	"scenario" text NOT NULL,
	"rate" numeric,
	"pension" numeric(18, 2),
	"per" text,
	"capital" numeric(18, 2),
	CONSTRAINT "expected_pensions_statement_id_age_months_scenario_rate_unique" UNIQUE NULLS NOT DISTINCT("statement_id","age_months","scenario","rate"),
	CONSTRAINT "expected_pensions_something" CHECK ("expected_pensions"."pension" IS NOT NULL OR "expected_pensions"."capital" IS NOT NULL),
	CONSTRAINT "expected_pensions_per" CHECK (("expected_pensions"."pension" IS NULL) = ("expected_pensions"."per" IS NULL))
);
--> statement-breakpoint
CREATE TABLE "terms" (
	"statement_id" uuid PRIMARY KEY NOT NULL,
	"paid_in" numeric(18, 2),
	"allowances" numeric(18, 2),
	"interest" numeric(18, 2)
);
--> statement-breakpoint
ALTER TABLE "expected_pensions" ADD CONSTRAINT "expected_pensions_statement_id_statements_id_fk" FOREIGN KEY ("statement_id") REFERENCES "public"."statements"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "terms" ADD CONSTRAINT "terms_statement_id_statements_id_fk" FOREIGN KEY ("statement_id") REFERENCES "public"."statements"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
-- Written by hand from here, as for holdings in 0017: the family sees it, the owner adds it, and it goes with its statement.
ALTER TABLE terms ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
GRANT SELECT, INSERT ON terms TO pica_app;
--> statement-breakpoint
CREATE POLICY visible ON terms FOR SELECT TO pica_app USING ((SELECT is_signed_in()));
--> statement-breakpoint
CREATE POLICY added ON terms FOR INSERT TO pica_app WITH CHECK ((SELECT is_owner()));
--> statement-breakpoint
ALTER TABLE expected_pensions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
GRANT SELECT, INSERT ON expected_pensions TO pica_app;
--> statement-breakpoint
CREATE POLICY visible ON expected_pensions FOR SELECT TO pica_app USING ((SELECT is_signed_in()));
--> statement-breakpoint
CREATE POLICY added ON expected_pensions FOR INSERT TO pica_app WITH CHECK ((SELECT is_owner()));
