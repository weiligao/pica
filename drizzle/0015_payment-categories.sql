CREATE TABLE "payee_categories" (
	"payee" text PRIMARY KEY NOT NULL,
	"category" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payment_categories" (
	"payment_id" uuid PRIMARY KEY NOT NULL,
	"category" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "payee" text;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "category" text;--> statement-breakpoint
ALTER TABLE "payment_categories" ADD CONSTRAINT "payment_categories_payment_id_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payments"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
-- Written by hand from here: everybody in the family corrects categories, like an account's name.
ALTER TABLE payee_categories ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE payment_categories ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE (category) ON payee_categories, payment_categories TO pica_app;
--> statement-breakpoint
GRANT DELETE ON payment_categories TO pica_app;
--> statement-breakpoint
CREATE POLICY family ON payee_categories TO pica_app USING ((SELECT is_signed_in())) WITH CHECK ((SELECT is_signed_in()));
--> statement-breakpoint
CREATE POLICY family ON payment_categories TO pica_app USING ((SELECT is_signed_in())) WITH CHECK ((SELECT is_signed_in()));
