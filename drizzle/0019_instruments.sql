CREATE TABLE "instruments" (
	"isin" text PRIMARY KEY NOT NULL,
	"cfi" text,
	"class" text,
	"looked_up_on" date NOT NULL
);
--> statement-breakpoint
-- Written by hand from here: the family sees it, and the daily job keeps it up to date in the owner's name.
ALTER TABLE instruments ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE (cfi, class, looked_up_on) ON instruments TO pica_app;
--> statement-breakpoint
CREATE POLICY visible ON instruments FOR SELECT TO pica_app USING ((SELECT is_signed_in()));
--> statement-breakpoint
CREATE POLICY added ON instruments FOR INSERT TO pica_app WITH CHECK ((SELECT is_owner()));
--> statement-breakpoint
CREATE POLICY changed ON instruments FOR UPDATE TO pica_app USING ((SELECT is_owner())) WITH CHECK ((SELECT is_owner()));
