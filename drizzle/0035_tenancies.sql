CREATE TABLE "deposits" (
	"tenancy_id" uuid PRIMARY KEY NOT NULL,
	"agreed" numeric(18, 2) NOT NULL,
	"bank" text,
	"is_tenants" boolean NOT NULL,
	"paid_on" date,
	"returned_on" date,
	"balance" numeric(18, 2),
	"balance_day" date,
	CONSTRAINT "deposits_agreed" CHECK ("deposits"."agreed" > 0),
	CONSTRAINT "deposits_returned_after_paid" CHECK ("deposits"."returned_on" IS NULL OR "deposits"."paid_on" <= "deposits"."returned_on"),
	CONSTRAINT "deposits_balance_has_day" CHECK (("deposits"."balance" IS NULL) = ("deposits"."balance_day" IS NULL))
);
--> statement-breakpoint
CREATE TABLE "rents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenancy_id" uuid NOT NULL,
	"property_id" uuid NOT NULL,
	"first_day" date NOT NULL,
	"net" numeric(18, 2) NOT NULL,
	"additional_costs" numeric(18, 2),
	CONSTRAINT "rents_tenancy_id_property_id_first_day_unique" UNIQUE("tenancy_id","property_id","first_day"),
	CONSTRAINT "rents_not_negative" CHECK ("rents"."net" >= 0 AND "rents"."additional_costs" > 0)
);
--> statement-breakpoint
CREATE TABLE "tenancies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"first_day" date NOT NULL,
	"last_day" date,
	"name" text NOT NULL,
	"phone" text,
	"email" text,
	CONSTRAINT "tenancies_period" CHECK ("tenancies"."last_day" >= "tenancies"."first_day")
);
--> statement-breakpoint
ALTER TABLE "deposits" ADD CONSTRAINT "deposits_tenancy_id_tenancies_id_fk" FOREIGN KEY ("tenancy_id") REFERENCES "public"."tenancies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rents" ADD CONSTRAINT "rents_tenancy_id_tenancies_id_fk" FOREIGN KEY ("tenancy_id") REFERENCES "public"."tenancies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rents" ADD CONSTRAINT "rents_property_id_properties_id_fk" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "rents_property_id_index" ON "rents" USING btree ("property_id");--> statement-breakpoint
-- Written by hand from here, as for payee_properties in 0031: everybody in the family types them in.
ALTER TABLE tenancies ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE rents ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE deposits ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON tenancies, rents, deposits TO pica_app;
--> statement-breakpoint
GRANT UPDATE ON tenancies TO pica_app;
--> statement-breakpoint
GRANT UPDATE (first_day) ON rents TO pica_app;
--> statement-breakpoint
CREATE POLICY family ON tenancies TO pica_app USING ((SELECT is_signed_in())) WITH CHECK ((SELECT is_signed_in()));
--> statement-breakpoint
CREATE POLICY family ON rents TO pica_app USING ((SELECT is_signed_in())) WITH CHECK ((SELECT is_signed_in()));
--> statement-breakpoint
CREATE POLICY family ON deposits TO pica_app USING ((SELECT is_signed_in())) WITH CHECK ((SELECT is_signed_in()));
