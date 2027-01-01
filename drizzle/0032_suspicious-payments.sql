CREATE TABLE "payment_checks" (
	"payment_id" uuid NOT NULL,
	"kind" text NOT NULL,
	CONSTRAINT "payment_checks_payment_id_kind_pk" PRIMARY KEY("payment_id","kind")
);
--> statement-breakpoint
CREATE TABLE "suspicion_limits" (
	"name" text PRIMARY KEY NOT NULL,
	"value" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "payment_checks" ADD CONSTRAINT "payment_checks_payment_id_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payments"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
-- Written by hand from here: everybody in the family looks at what stands out, and changes the limits.
ALTER TABLE payment_checks ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE suspicion_limits ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
GRANT SELECT, INSERT ON payment_checks TO pica_app;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE, UPDATE (value) ON suspicion_limits TO pica_app;
--> statement-breakpoint
CREATE POLICY family ON payment_checks TO pica_app USING ((SELECT is_signed_in())) WITH CHECK ((SELECT is_signed_in()));
--> statement-breakpoint
CREATE POLICY family ON suspicion_limits TO pica_app USING ((SELECT is_signed_in())) WITH CHECK ((SELECT is_signed_in()));
