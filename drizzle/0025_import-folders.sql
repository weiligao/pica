CREATE TABLE "import_folders" (
	"id" boolean PRIMARY KEY DEFAULT true NOT NULL,
	"folder" text,
	"dry_run_folder" text,
	CONSTRAINT "import_folders_one_row" CHECK ("import_folders"."id")
);

--> statement-breakpoint
-- Written by hand from here: only the owner sees and changes it.
ALTER TABLE import_folders ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
GRANT SELECT, INSERT ON import_folders TO pica_app;
--> statement-breakpoint
GRANT UPDATE (folder, dry_run_folder) ON import_folders TO pica_app;
--> statement-breakpoint
CREATE POLICY owned ON import_folders FOR ALL TO pica_app USING ((SELECT is_owner())) WITH CHECK ((SELECT is_owner()));
