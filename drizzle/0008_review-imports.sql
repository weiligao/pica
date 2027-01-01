ALTER TABLE "account_numbers" ADD COLUMN "document_id" uuid;--> statement-breakpoint
ALTER TABLE "account_numbers" ADD CONSTRAINT "account_numbers_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- A number that was another account's is taken back with its document.
GRANT DELETE ON account_numbers TO pica_app;
--> statement-breakpoint
CREATE POLICY removed ON account_numbers FOR DELETE TO pica_app USING ((SELECT is_owner()));
