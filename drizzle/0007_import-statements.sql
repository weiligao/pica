CREATE TABLE "uploads" (
	"ticket_hash" text PRIMARY KEY NOT NULL,
	"statement" jsonb NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "file_label" text NOT NULL;--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_bank_id_file_label_unique" UNIQUE("bank_id","file_label");--> statement-breakpoint
-- The import adds accounts and banks. `uploads` stays closed to pica_app, like what signs people in.
GRANT INSERT ON accounts, banks TO pica_app;
--> statement-breakpoint
CREATE POLICY added ON accounts FOR INSERT TO pica_app WITH CHECK ((SELECT is_owner()));
--> statement-breakpoint
CREATE POLICY added ON banks FOR INSERT TO pica_app WITH CHECK ((SELECT is_owner()));
--> statement-breakpoint
-- A file that waited can be imported later, or can have changed.
GRANT UPDATE (fingerprint) ON documents TO pica_app;
