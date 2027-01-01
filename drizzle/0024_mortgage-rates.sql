CREATE TABLE "extra_repayments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"day" date NOT NULL,
	"amount" numeric(18, 2) NOT NULL,
	CONSTRAINT "extra_repayments_account_id_day_unique" UNIQUE("account_id","day"),
	CONSTRAINT "extra_repayments_amount" CHECK ("extra_repayments"."amount" > 0)
);
--> statement-breakpoint
ALTER TABLE "terms" ADD COLUMN "rate_kind" text;--> statement-breakpoint
ALTER TABLE "terms" ADD COLUMN "margin" numeric;--> statement-breakpoint
ALTER TABLE "extra_repayments" ADD CONSTRAINT "extra_repayments_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- Written by hand from here, as for amortization_plans in 0023: everybody in the family types them in and corrects them.
ALTER TABLE extra_repayments ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE, UPDATE (amount) ON extra_repayments TO pica_app;
--> statement-breakpoint
CREATE POLICY family ON extra_repayments TO pica_app USING ((SELECT is_signed_in())) WITH CHECK ((SELECT is_signed_in()));
