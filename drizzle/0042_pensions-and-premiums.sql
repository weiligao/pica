ALTER TABLE "retirement_plans" DROP CONSTRAINT "retirement_plans_amounts";--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "takes_capital" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "forecast_assumptions" ADD COLUMN "health" numeric(4, 2) DEFAULT '3.80' NOT NULL;--> statement-breakpoint
ALTER TABLE "forecast_assumptions" ADD COLUMN "payout_tax" numeric(4, 2) DEFAULT '8.00' NOT NULL;--> statement-breakpoint
ALTER TABLE "retirement_plans" ADD COLUMN "health_premium" numeric(18, 2);--> statement-breakpoint
ALTER TABLE "retirement_plans" ADD COLUMN "ahv_age" integer;--> statement-breakpoint
ALTER TABLE "retirement_plans" ADD COLUMN "german_pension_age" integer;--> statement-breakpoint
ALTER TABLE "retirement_plans" ADD COLUMN "paid_pension" numeric(18, 2);--> statement-breakpoint
ALTER TABLE "retirement_plans" ADD CONSTRAINT "retirement_plans_amounts" CHECK (least("retirement_plans"."spending", "retirement_plans"."saving", "retirement_plans"."other_income", "retirement_plans"."ahv", "retirement_plans"."german_pension", "retirement_plans"."paid_pension", "retirement_plans"."health_premium") >= 0);--> statement-breakpoint
-- Written by hand from here: everybody in the family changes them, like the rest of these tables.
GRANT UPDATE (takes_capital) ON accounts TO pica_app;
--> statement-breakpoint
GRANT UPDATE (paid_pension, health_premium, ahv_age, german_pension_age) ON retirement_plans TO pica_app;
--> statement-breakpoint
GRANT UPDATE (health, payout_tax) ON forecast_assumptions TO pica_app;
