CREATE TABLE "account_numbers" (
	"fingerprint" text PRIMARY KEY NOT NULL,
	"account_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"onedrive_id" text NOT NULL,
	"fingerprint" text,
	"name" text NOT NULL,
	"folder" text NOT NULL,
	"status" text NOT NULL,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "documents_onedrive_id_unique" UNIQUE("onedrive_id"),
	CONSTRAINT "documents_pending_has_reason" CHECK (("documents"."status" = 'pending') = ("documents"."reason" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "flags" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"document_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"answer" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"answered_at" timestamp with time zone,
	CONSTRAINT "flags_answered" CHECK (("flags"."answer" IS NULL) = ("flags"."answered_at" IS NULL))
);
--> statement-breakpoint
CREATE TABLE "import_log" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "import_log_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"document_id" uuid NOT NULL,
	"event" text NOT NULL,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"statement_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"day" date NOT NULL,
	"amount" numeric(18, 2) NOT NULL,
	"text" text NOT NULL,
	CONSTRAINT "payments_statement_id_position_unique" UNIQUE("statement_id","position")
);
--> statement-breakpoint
CREATE TABLE "statements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"document_id" uuid NOT NULL,
	"first_day" date NOT NULL,
	"last_day" date NOT NULL,
	"opening" numeric(18, 2) NOT NULL,
	"closing" numeric(18, 2) NOT NULL,
	"printed_name" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "statements_account_id_first_day_last_day_unique" UNIQUE("account_id","first_day","last_day"),
	CONSTRAINT "statements_period" CHECK ("statements"."first_day" <= "statements"."last_day")
);
--> statement-breakpoint
ALTER TABLE "account_numbers" ADD CONSTRAINT "account_numbers_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "flags" ADD CONSTRAINT "flags_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_log" ADD CONSTRAINT "import_log_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_statement_id_statements_id_fk" FOREIGN KEY ("statement_id") REFERENCES "public"."statements"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "statements" ADD CONSTRAINT "statements_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "statements" ADD CONSTRAINT "statements_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "account_numbers_account_id_index" ON "account_numbers" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX "documents_user_id_index" ON "documents" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "documents_fingerprint_index" ON "documents" USING btree ("fingerprint");--> statement-breakpoint
CREATE INDEX "flags_document_id_index" ON "flags" USING btree ("document_id");--> statement-breakpoint
CREATE INDEX "import_log_document_id_index" ON "import_log" USING btree ("document_id");--> statement-breakpoint
CREATE INDEX "payments_day_index" ON "payments" USING btree ("day");--> statement-breakpoint
CREATE INDEX "statements_document_id_index" ON "statements" USING btree ("document_id");
--> statement-breakpoint
-- Written by hand from here, as in 0005: the family sees everything, and who imported something adds and changes it.
ALTER TABLE account_numbers ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE documents ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE statements ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE flags ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
-- Figures are never changed, only added, or taken back with their whole statement.
GRANT SELECT, INSERT ON account_numbers, documents, statements, payments, flags TO pica_app;
--> statement-breakpoint
GRANT UPDATE (name, folder, status, reason) ON documents TO pica_app;
--> statement-breakpoint
GRANT UPDATE (answer, answered_at) ON flags TO pica_app;
--> statement-breakpoint
GRANT DELETE ON statements TO pica_app;
--> statement-breakpoint
CREATE POLICY visible ON account_numbers FOR SELECT TO pica_app USING ((SELECT is_signed_in()));
--> statement-breakpoint
CREATE POLICY added ON account_numbers FOR INSERT TO pica_app WITH CHECK (
  account_id IN (SELECT id FROM accounts WHERE accounts.user_id = current_setting('app.user_id', true))
);
--> statement-breakpoint
CREATE POLICY visible ON documents FOR SELECT TO pica_app USING ((SELECT is_signed_in()));
--> statement-breakpoint
CREATE POLICY added ON documents FOR INSERT TO pica_app WITH CHECK (
  user_id = current_setting('app.user_id', true)
);
--> statement-breakpoint
CREATE POLICY visible ON statements FOR SELECT TO pica_app USING ((SELECT is_signed_in()));
--> statement-breakpoint
CREATE POLICY added ON statements FOR INSERT TO pica_app WITH CHECK (
  account_id IN (SELECT id FROM accounts WHERE accounts.user_id = current_setting('app.user_id', true))
  AND document_id IN (SELECT id FROM documents WHERE documents.user_id = current_setting('app.user_id', true))
);
--> statement-breakpoint
CREATE POLICY visible ON payments FOR SELECT TO pica_app USING ((SELECT is_signed_in()));
--> statement-breakpoint
CREATE POLICY added ON payments FOR INSERT TO pica_app WITH CHECK (
  statement_id IN (
    SELECT statements.id FROM statements JOIN documents ON documents.id = statements.document_id
    WHERE documents.user_id = current_setting('app.user_id', true)
  )
);
--> statement-breakpoint
CREATE POLICY visible ON flags FOR SELECT TO pica_app USING ((SELECT is_signed_in()));
--> statement-breakpoint
CREATE POLICY added ON flags FOR INSERT TO pica_app WITH CHECK (
  document_id IN (SELECT id FROM documents WHERE documents.user_id = current_setting('app.user_id', true))
);
--> statement-breakpoint
CREATE POLICY changed ON documents FOR UPDATE TO pica_app USING (
  user_id = current_setting('app.user_id', true)
);
--> statement-breakpoint
CREATE POLICY changed ON flags FOR UPDATE TO pica_app USING (
  document_id IN (SELECT id FROM documents WHERE documents.user_id = current_setting('app.user_id', true))
);
--> statement-breakpoint
CREATE POLICY removed ON statements FOR DELETE TO pica_app USING (
  account_id IN (SELECT id FROM accounts WHERE accounts.user_id = current_setting('app.user_id', true))
  AND document_id IN (SELECT id FROM documents WHERE documents.user_id = current_setting('app.user_id', true))
);
--> statement-breakpoint
ALTER TABLE import_log ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
GRANT SELECT, INSERT ON import_log TO pica_app;
--> statement-breakpoint
CREATE POLICY visible ON import_log FOR SELECT TO pica_app USING ((SELECT is_signed_in()));
--> statement-breakpoint
CREATE POLICY added ON import_log FOR INSERT TO pica_app WITH CHECK (
  document_id IN (SELECT id FROM documents WHERE documents.user_id = current_setting('app.user_id', true))
);
