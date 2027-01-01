CREATE TABLE "payee_properties" (
	"payee" text PRIMARY KEY NOT NULL,
	"property_id" uuid
);
--> statement-breakpoint
CREATE TABLE "payment_properties" (
	"payment_id" uuid PRIMARY KEY NOT NULL,
	"property_id" uuid
);
--> statement-breakpoint
CREATE TABLE "property_years" (
	"property_id" uuid NOT NULL,
	"year" integer NOT NULL,
	"additional_costs" numeric(18, 2),
	"fund_paid" numeric(18, 2),
	"fund_balance" numeric(18, 2),
	CONSTRAINT "property_years_property_id_year_pk" PRIMARY KEY("property_id","year"),
	CONSTRAINT "property_years_any" CHECK (num_nonnulls("property_years"."additional_costs", "property_years"."fund_paid", "property_years"."fund_balance") > 0)
);
--> statement-breakpoint
ALTER TABLE "payee_properties" ADD CONSTRAINT "payee_properties_property_id_properties_id_fk" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_properties" ADD CONSTRAINT "payment_properties_payment_id_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_properties" ADD CONSTRAINT "payment_properties_property_id_properties_id_fk" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "property_years" ADD CONSTRAINT "property_years_property_id_properties_id_fk" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "payee_properties_property_id_index" ON "payee_properties" USING btree ("property_id");--> statement-breakpoint
CREATE INDEX "payment_properties_property_id_index" ON "payment_properties" USING btree ("property_id");--> statement-breakpoint
-- Written by hand from here, as for payee_categories in 0015: everybody in the family assigns payments and types figures in.
ALTER TABLE payee_properties ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE payment_properties ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE property_years ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE, UPDATE (property_id) ON payee_properties, payment_properties TO pica_app;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON property_years TO pica_app;
--> statement-breakpoint
CREATE POLICY family ON payee_properties TO pica_app USING ((SELECT is_signed_in())) WITH CHECK ((SELECT is_signed_in()));
--> statement-breakpoint
CREATE POLICY family ON payment_properties TO pica_app USING ((SELECT is_signed_in())) WITH CHECK ((SELECT is_signed_in()));
--> statement-breakpoint
CREATE POLICY family ON property_years TO pica_app USING ((SELECT is_signed_in())) WITH CHECK ((SELECT is_signed_in()));
