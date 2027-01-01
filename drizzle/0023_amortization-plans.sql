CREATE TABLE "amortization_plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"first_day" date NOT NULL,
	"last_day" date,
	"every" text NOT NULL,
	"amount" numeric(18, 2) NOT NULL,
	"rate" numeric,
	CONSTRAINT "amortization_plans_account_id_first_day_unique" UNIQUE("account_id","first_day"),
	CONSTRAINT "amortization_plans_days" CHECK ("amortization_plans"."first_day" <= "amortization_plans"."last_day"),
	CONSTRAINT "amortization_plans_amount" CHECK ("amortization_plans"."amount" > 0),
	CONSTRAINT "amortization_plans_rate" CHECK ("amortization_plans"."rate" IS NULL OR "amortization_plans"."last_day" IS NOT NULL)
);
--> statement-breakpoint
ALTER TABLE "amortization_plans" ADD CONSTRAINT "amortization_plans_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- Written by hand from here, as for payee_categories in 0015: everybody in the family types them in and corrects them.
ALTER TABLE amortization_plans ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE, UPDATE (last_day, every, amount, rate) ON amortization_plans TO pica_app;
--> statement-breakpoint
CREATE POLICY family ON amortization_plans TO pica_app USING ((SELECT is_signed_in())) WITH CHECK ((SELECT is_signed_in()));
