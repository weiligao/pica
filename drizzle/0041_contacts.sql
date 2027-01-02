CREATE TABLE "contacts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"property_id" uuid NOT NULL,
	"role" text NOT NULL,
	"name" text NOT NULL,
	"phone" text,
	"email" text
);
--> statement-breakpoint
CREATE TABLE "property_documents" (
	"property_id" uuid NOT NULL,
	"document_id" uuid NOT NULL,
	CONSTRAINT "property_documents_property_id_document_id_pk" PRIMARY KEY("property_id","document_id")
);
--> statement-breakpoint
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_property_id_properties_id_fk" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "property_documents" ADD CONSTRAINT "property_documents_property_id_properties_id_fk" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "property_documents" ADD CONSTRAINT "property_documents_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "contacts_property_id_index" ON "contacts" USING btree ("property_id");--> statement-breakpoint
CREATE INDEX "property_documents_document_id_index" ON "property_documents" USING btree ("document_id");
--> statement-breakpoint
-- Written by hand from here, as for tenancies in 0035: everybody in the family types them in.
ALTER TABLE contacts ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE property_documents ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON contacts, property_documents TO pica_app;
--> statement-breakpoint
GRANT UPDATE (role, name, phone, email) ON contacts TO pica_app;
--> statement-breakpoint
CREATE POLICY family ON contacts TO pica_app USING ((SELECT is_signed_in())) WITH CHECK ((SELECT is_signed_in()));
--> statement-breakpoint
CREATE POLICY family ON property_documents TO pica_app USING ((SELECT is_signed_in())) WITH CHECK ((SELECT is_signed_in()));
