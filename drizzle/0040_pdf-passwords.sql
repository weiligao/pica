CREATE TABLE "pdf_passwords" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"label" text NOT NULL,
	"secret" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "uploads" ALTER COLUMN "statement" DROP NOT NULL;--> statement-breakpoint
-- Written by hand from here: everybody in the family saves and removes them. They are encrypted, and never changed.
ALTER TABLE pdf_passwords ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON pdf_passwords TO pica_app;
--> statement-breakpoint
CREATE POLICY family ON pdf_passwords FOR ALL TO pica_app USING ((SELECT is_signed_in())) WITH CHECK ((SELECT is_signed_in()));
