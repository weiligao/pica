CREATE TABLE "absences" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"first_day" date NOT NULL,
	"last_day" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "absences_account_id_first_day_last_day_unique" UNIQUE NULLS NOT DISTINCT("account_id","first_day","last_day"),
	CONSTRAINT "absences_period" CHECK ("absences"."first_day" <= "absences"."last_day")
);
--> statement-breakpoint
ALTER TABLE "absences" ADD CONSTRAINT "absences_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- Written by hand from here, as in 0006: the family sees it, and the owner adds and removes it.
ALTER TABLE absences ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON absences TO pica_app;
--> statement-breakpoint
CREATE POLICY visible ON absences FOR SELECT TO pica_app USING ((SELECT is_signed_in()));
--> statement-breakpoint
CREATE POLICY added ON absences FOR INSERT TO pica_app WITH CHECK ((SELECT is_owner()));
--> statement-breakpoint
CREATE POLICY removed ON absences FOR DELETE TO pica_app USING ((SELECT is_owner()));
