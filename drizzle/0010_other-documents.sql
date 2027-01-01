ALTER TABLE "documents" ADD COLUMN "kind" text;--> statement-breakpoint
ALTER TABLE "documents" ADD COLUMN "filed_name" text;--> statement-breakpoint
ALTER TABLE "documents" ADD COLUMN "filed_folder" text;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_kind_has_place" CHECK (("documents"."kind" IS NULL) = ("documents"."filed_name" IS NULL) AND ("documents"."kind" IS NULL) = ("documents"."filed_folder" IS NULL));--> statement-breakpoint
-- Written by hand: a file that waited can turn out to be a document that is only filed.
GRANT UPDATE (kind, filed_name, filed_folder) ON documents TO pica_app;
