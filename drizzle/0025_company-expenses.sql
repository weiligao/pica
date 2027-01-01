CREATE TABLE "company_expenses" (
	"payment_id" uuid PRIMARY KEY NOT NULL,
	"is_repaid" boolean DEFAULT false NOT NULL,
	"salary_id" uuid,
	CONSTRAINT "company_expenses_repaid_once" CHECK (NOT "company_expenses"."is_repaid" OR "company_expenses"."salary_id" IS NULL)
);
--> statement-breakpoint
ALTER TABLE "company_expenses" ADD CONSTRAINT "company_expenses_payment_id_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_expenses" ADD CONSTRAINT "company_expenses_salary_id_payments_id_fk" FOREIGN KEY ("salary_id") REFERENCES "public"."payments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "company_expenses_salary_id_index" ON "company_expenses" USING btree ("salary_id");--> statement-breakpoint
-- Written by hand from here: everybody in the family marks them, like categories.
ALTER TABLE company_expenses ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE, UPDATE (is_repaid, salary_id) ON company_expenses TO pica_app;
--> statement-breakpoint
CREATE POLICY family ON company_expenses TO pica_app USING ((SELECT is_signed_in())) WITH CHECK ((SELECT is_signed_in()));
