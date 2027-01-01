CREATE TABLE "holding_classes" (
	"isin" text PRIMARY KEY NOT NULL,
	"class" text NOT NULL
);
--> statement-breakpoint
-- Written by hand from here, as for payee_categories in 0015: everybody in the family corrects it.
ALTER TABLE holding_classes ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE (class) ON holding_classes TO pica_app;
--> statement-breakpoint
CREATE POLICY family ON holding_classes TO pica_app USING ((SELECT is_signed_in())) WITH CHECK ((SELECT is_signed_in()));
