CREATE TABLE "payment_numbers" (
	"payment_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"fingerprint" text NOT NULL,
	CONSTRAINT "payment_numbers_payment_id_kind_fingerprint_pk" PRIMARY KEY("payment_id","kind","fingerprint")
);
--> statement-breakpoint
ALTER TABLE "account_numbers" ADD COLUMN "iban" text;--> statement-breakpoint
ALTER TABLE "documents" ADD COLUMN "has_numbers" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "payment_numbers" ADD CONSTRAINT "payment_numbers_payment_id_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "payment_numbers_fingerprint_index" ON "payment_numbers" USING btree ("fingerprint");--> statement-breakpoint
-- Written by hand from here: as for payments, which take them along. Only the owner's import adds them.
ALTER TABLE payment_numbers ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
GRANT SELECT, INSERT ON payment_numbers TO pica_app;
--> statement-breakpoint
CREATE POLICY visible ON payment_numbers FOR SELECT TO pica_app USING ((SELECT is_signed_in()));
--> statement-breakpoint
CREATE POLICY added ON payment_numbers FOR INSERT TO pica_app WITH CHECK ((SELECT is_owner()));
--> statement-breakpoint
GRANT UPDATE (iban) ON account_numbers TO pica_app;
--> statement-breakpoint
CREATE POLICY changed ON account_numbers FOR UPDATE TO pica_app USING ((SELECT is_owner()));
--> statement-breakpoint
GRANT UPDATE (has_numbers) ON documents TO pica_app;
