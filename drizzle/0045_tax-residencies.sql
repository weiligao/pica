CREATE TABLE "tax_residencies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"first_day" date NOT NULL,
	"country" text NOT NULL,
	"canton" text,
	"has_other_home" boolean NOT NULL,
	CONSTRAINT "tax_residencies_user_id_first_day_unique" UNIQUE("user_id","first_day"),
	CONSTRAINT "tax_residencies_canton" CHECK (("tax_residencies"."country" = 'CH') = ("tax_residencies"."canton" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "tax_residencies" ADD CONSTRAINT "tax_residencies_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE tax_residencies ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON tax_residencies TO pica_app;
--> statement-breakpoint
GRANT UPDATE (country, canton, has_other_home) ON tax_residencies TO pica_app;
--> statement-breakpoint
CREATE POLICY family ON tax_residencies TO pica_app USING ((SELECT is_signed_in())) WITH CHECK ((SELECT is_signed_in()));
