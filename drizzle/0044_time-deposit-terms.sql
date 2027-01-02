CREATE TABLE "time_deposit_terms" (
	"account_id" uuid PRIMARY KEY NOT NULL,
	"rate" numeric,
	"last_day" date NOT NULL
);
--> statement-breakpoint
ALTER TABLE "time_deposit_terms" ADD CONSTRAINT "time_deposit_terms_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
-- Written by hand from here: everybody in the family types in and removes the terms of a time deposit.
ALTER TABLE time_deposit_terms ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE, UPDATE (rate, last_day) ON time_deposit_terms TO pica_app;
--> statement-breakpoint
CREATE POLICY family ON time_deposit_terms TO pica_app USING ((SELECT is_signed_in())) WITH CHECK ((SELECT is_signed_in()));
