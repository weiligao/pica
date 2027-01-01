CREATE TABLE "forecast_assumptions" (
	"id" boolean PRIMARY KEY DEFAULT true NOT NULL,
	"inflation" numeric(4, 2) NOT NULL,
	"cash" numeric(4, 2) NOT NULL,
	"bonds" numeric(4, 2) NOT NULL,
	"shares" numeric(4, 2) NOT NULL,
	"other" numeric(4, 2) NOT NULL,
	CONSTRAINT "forecast_assumptions_one_row" CHECK ("forecast_assumptions"."id")
);
--> statement-breakpoint
CREATE TABLE "retirement_plans" (
	"user_id" text PRIMARY KEY NOT NULL,
	"birth_year" integer NOT NULL,
	"retirement_age" integer NOT NULL,
	"last_age" integer NOT NULL,
	"currency" text NOT NULL,
	"spending" numeric(18, 2) NOT NULL,
	"saving" numeric(18, 2) NOT NULL,
	"other_income" numeric(18, 2) NOT NULL,
	"ahv" numeric(18, 2),
	"german_pension" numeric(18, 2),
	CONSTRAINT "retirement_plans_ages" CHECK ("retirement_plans"."last_age" >= "retirement_plans"."retirement_age"),
	CONSTRAINT "retirement_plans_amounts" CHECK (least("retirement_plans"."spending", "retirement_plans"."saving", "retirement_plans"."other_income", "retirement_plans"."ahv", "retirement_plans"."german_pension") >= 0)
);
--> statement-breakpoint
ALTER TABLE "retirement_plans" ADD CONSTRAINT "retirement_plans_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- Written by hand from here: everybody in the family sees and changes them, like properties.
ALTER TABLE retirement_plans ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE forecast_assumptions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON retirement_plans TO pica_app;
--> statement-breakpoint
GRANT UPDATE (birth_year, retirement_age, last_age, currency, spending, saving, other_income, ahv, german_pension) ON retirement_plans TO pica_app;
--> statement-breakpoint
GRANT SELECT, INSERT ON forecast_assumptions TO pica_app;
--> statement-breakpoint
GRANT UPDATE (inflation, cash, bonds, shares, other) ON forecast_assumptions TO pica_app;
--> statement-breakpoint
CREATE POLICY family ON retirement_plans TO pica_app USING ((SELECT is_signed_in())) WITH CHECK ((SELECT is_signed_in()));
--> statement-breakpoint
CREATE POLICY family ON forecast_assumptions TO pica_app USING ((SELECT is_signed_in())) WITH CHECK ((SELECT is_signed_in()));
