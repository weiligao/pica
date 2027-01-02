CREATE TABLE "price_indexes" (
	"country" text NOT NULL,
	"base" text NOT NULL,
	"month" text NOT NULL,
	"value" numeric(6, 1) NOT NULL,
	CONSTRAINT "price_indexes_country_base_month_pk" PRIMARY KEY("country","base","month"),
	CONSTRAINT "price_indexes_positive" CHECK ("price_indexes"."value" > 0)
);
--> statement-breakpoint
ALTER TABLE "rents" ADD COLUMN "index_month" text;--> statement-breakpoint
ALTER TABLE "rents" ADD CONSTRAINT "rents_index_month" CHECK ("rents"."index_month" ~ '^[0-9]{4}-[0-9]{2}$');
--> statement-breakpoint
-- Written by hand, as Drizzle Kit doesn't write grants. Outside `asUser`, like exchange rates.
GRANT SELECT, INSERT ON price_indexes TO pica_web;
