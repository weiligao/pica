ALTER TABLE "property_years" DROP CONSTRAINT "property_years_any";--> statement-breakpoint
ALTER TABLE "property_years" ADD COLUMN "tax_value" numeric(18, 2);--> statement-breakpoint
ALTER TABLE "property_years" ADD COLUMN "rental_value" numeric(18, 2);--> statement-breakpoint
ALTER TABLE "property_years" ADD CONSTRAINT "property_years_any" CHECK (num_nonnulls("property_years"."additional_costs", "property_years"."fund_paid", "property_years"."fund_balance", "property_years"."tax_value", "property_years"."rental_value") > 0);