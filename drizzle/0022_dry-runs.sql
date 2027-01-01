CREATE TABLE "dry_run_files" (
	"dry_run_id" uuid NOT NULL,
	"onedrive_id" text NOT NULL,
	"name" text NOT NULL,
	"problems" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"outcome" jsonb,
	"handed_in_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "dry_run_files_dry_run_id_onedrive_id_pk" PRIMARY KEY("dry_run_id","onedrive_id")
);
--> statement-breakpoint
CREATE TABLE "dry_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "uploads" ADD COLUMN "dry_run_id" uuid;--> statement-breakpoint
ALTER TABLE "dry_run_files" ADD CONSTRAINT "dry_run_files_dry_run_id_dry_runs_id_fk" FOREIGN KEY ("dry_run_id") REFERENCES "public"."dry_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "uploads" ADD CONSTRAINT "uploads_dry_run_id_dry_runs_id_fk" FOREIGN KEY ("dry_run_id") REFERENCES "public"."dry_runs"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
-- Written by hand from here: everybody can know that a dry run is on, only the owner sees and changes what is in it.
ALTER TABLE dry_runs ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE dry_run_files ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
GRANT SELECT ON dry_runs TO pica_web;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON dry_runs, dry_run_files TO pica_app;
--> statement-breakpoint
GRANT UPDATE (name, problems, outcome, handed_in_at) ON dry_run_files TO pica_app;
--> statement-breakpoint
CREATE POLICY known ON dry_runs FOR SELECT TO pica_web USING (true);
--> statement-breakpoint
CREATE POLICY owned ON dry_runs FOR ALL TO pica_app USING ((SELECT is_owner())) WITH CHECK ((SELECT is_owner()));
--> statement-breakpoint
CREATE POLICY owned ON dry_run_files FOR ALL TO pica_app USING ((SELECT is_owner())) WITH CHECK ((SELECT is_owner()));
