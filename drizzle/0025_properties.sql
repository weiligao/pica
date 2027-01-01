CREATE TABLE "borrower_people" (
	"account_id" uuid NOT NULL,
	"name" text NOT NULL,
	"user_id" text,
	"co_owner_id" uuid,
	CONSTRAINT "borrower_people_account_id_name_pk" PRIMARY KEY("account_id","name"),
	CONSTRAINT "borrower_people_one" CHECK (("borrower_people"."user_id" IS NULL) <> ("borrower_people"."co_owner_id" IS NULL))
);
--> statement-breakpoint
CREATE TABLE "co_owners" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"is_family" boolean NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mortgage_properties" (
	"account_id" uuid NOT NULL,
	"property_id" uuid NOT NULL,
	CONSTRAINT "mortgage_properties_account_id_property_id_pk" PRIMARY KEY("account_id","property_id")
);
--> statement-breakpoint
CREATE TABLE "properties" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"country" text NOT NULL,
	"address" text,
	"currency" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "property_shares" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"property_id" uuid NOT NULL,
	"first_day" date NOT NULL,
	"user_id" text,
	"co_owner_id" uuid,
	"numerator" integer NOT NULL,
	"denominator" integer NOT NULL,
	CONSTRAINT "property_shares_one_owner" CHECK ("property_shares"."user_id" IS NULL OR "property_shares"."co_owner_id" IS NULL),
	CONSTRAINT "property_shares_of_one" CHECK ("property_shares"."numerator" > 0 AND "property_shares"."numerator" <= "property_shares"."denominator")
);
--> statement-breakpoint
CREATE TABLE "property_values" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"property_id" uuid NOT NULL,
	"day" date NOT NULL,
	"value" numeric(18, 2) NOT NULL,
	"source" text NOT NULL,
	CONSTRAINT "property_values_property_id_day_unique" UNIQUE("property_id","day"),
	CONSTRAINT "property_values_positive" CHECK ("property_values"."value" > 0)
);
--> statement-breakpoint
ALTER TABLE "borrower_people" ADD CONSTRAINT "borrower_people_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "borrower_people" ADD CONSTRAINT "borrower_people_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "borrower_people" ADD CONSTRAINT "borrower_people_co_owner_id_co_owners_id_fk" FOREIGN KEY ("co_owner_id") REFERENCES "public"."co_owners"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mortgage_properties" ADD CONSTRAINT "mortgage_properties_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mortgage_properties" ADD CONSTRAINT "mortgage_properties_property_id_properties_id_fk" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "property_shares" ADD CONSTRAINT "property_shares_property_id_properties_id_fk" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "property_shares" ADD CONSTRAINT "property_shares_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "property_shares" ADD CONSTRAINT "property_shares_co_owner_id_co_owners_id_fk" FOREIGN KEY ("co_owner_id") REFERENCES "public"."co_owners"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "property_values" ADD CONSTRAINT "property_values_property_id_properties_id_fk" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "borrower_people_user_id_index" ON "borrower_people" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "borrower_people_co_owner_id_index" ON "borrower_people" USING btree ("co_owner_id");--> statement-breakpoint
CREATE INDEX "mortgage_properties_property_id_index" ON "mortgage_properties" USING btree ("property_id");--> statement-breakpoint
CREATE INDEX "property_shares_property_id_index" ON "property_shares" USING btree ("property_id");--> statement-breakpoint
CREATE INDEX "property_shares_user_id_index" ON "property_shares" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "property_shares_co_owner_id_index" ON "property_shares" USING btree ("co_owner_id");--> statement-breakpoint
-- Written by hand from here: everybody in the family adds and changes properties, like an account's name.
ALTER TABLE properties ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE co_owners ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE property_shares ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE property_values ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE borrower_people ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE mortgage_properties ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON properties, co_owners, property_shares, property_values, borrower_people, mortgage_properties TO pica_app;
--> statement-breakpoint
GRANT UPDATE (name, kind, country, address) ON properties TO pica_app;
--> statement-breakpoint
CREATE POLICY family ON properties TO pica_app USING ((SELECT is_signed_in())) WITH CHECK ((SELECT is_signed_in()));
--> statement-breakpoint
CREATE POLICY family ON co_owners TO pica_app USING ((SELECT is_signed_in())) WITH CHECK ((SELECT is_signed_in()));
--> statement-breakpoint
CREATE POLICY family ON property_shares TO pica_app USING ((SELECT is_signed_in())) WITH CHECK ((SELECT is_signed_in()));
--> statement-breakpoint
CREATE POLICY family ON property_values TO pica_app USING ((SELECT is_signed_in())) WITH CHECK ((SELECT is_signed_in()));
--> statement-breakpoint
CREATE POLICY family ON borrower_people TO pica_app USING ((SELECT is_signed_in())) WITH CHECK ((SELECT is_signed_in()));
--> statement-breakpoint
CREATE POLICY family ON mortgage_properties TO pica_app USING ((SELECT is_signed_in())) WITH CHECK ((SELECT is_signed_in()));
