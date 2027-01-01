CREATE TABLE "balance_alerts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"side" text NOT NULL,
	"amount" numeric(18, 2) NOT NULL,
	"seen_day" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "balance_alerts" ADD CONSTRAINT "balance_alerts_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
-- Written by hand from here: everybody in the family sets alerts and says what is in order.
ALTER TABLE balance_alerts ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE, UPDATE (seen_day) ON balance_alerts TO pica_app;
--> statement-breakpoint
CREATE POLICY family ON balance_alerts TO pica_app USING ((SELECT is_signed_in())) WITH CHECK ((SELECT is_signed_in()));
